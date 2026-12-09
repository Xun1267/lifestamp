import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { validateLibrary } from "./backup";
import type { LibraryData } from "./types";

const authKey = "reading-time-shelf-cloud-auth";
let clientPromise: Promise<SupabaseClient> | undefined;
function getClient() {
  return clientPromise ??= import("@supabase/supabase-js").then(({ createClient }) => createClient(
    "https://bezqnsvzvzfwitktgfnr.supabase.co",
    "sb_publishable_kY9mN0VelbHXwZ9JdSA9-w_muj1Frno",
    { auth: { storageKey: authKey } },
  )).catch(error => { clientPromise = undefined; throw error; });
}
type Snapshot = { revision: number; payload: LibraryData };
type Mutation = { before: LibraryData; after: LibraryData };

function mergeRows<T extends { id: string }>(remote: T[], before: T[], after: T[]) {
  const rows = new Map(remote.map(row => [row.id, row]));
  const prior = new Map(before.map(row => [row.id, row]));
  const next = new Map(after.map(row => [row.id, row]));
  for (const id of prior.keys()) if (!next.has(id)) rows.delete(id);
  for (const [id, row] of next) {
    if (JSON.stringify(prior.get(id)) !== JSON.stringify(row)) rows.set(id, row);
  }
  return [...rows.values()];
}

// Apply the edits made on this device to the latest server state.
function applyMutation(remote: LibraryData, { before, after }: Mutation): LibraryData {
  const works = mergeRows(remote.works, before.works, after.works);
  const workIds = new Set(works.map(work => work.id));
  const editions = mergeRows(remote.editions, before.editions, after.editions).filter(row => workIds.has(row.workId));
  const editionIds = new Set(editions.map(edition => edition.id));
  const readingRecords = mergeRows(remote.readingRecords, before.readingRecords, after.readingRecords).filter(row => editionIds.has(row.editionId));
  const recordIds = new Set(readingRecords.map(record => record.id));
  return {
    works, editions, readingRecords,
    readingBlocks: mergeRows(remote.readingBlocks, before.readingBlocks, after.readingBlocks).filter(row => recordIds.has(row.readingRecordId)),
    screenings: mergeRows(remote.screenings ?? [], before.screenings ?? [], after.screenings ?? []),
  };
}

async function readSnapshot(ownerId: string): Promise<Snapshot> {
  const client = await getClient();
  const { data, error } = await client.from("shelf_cloud").select("revision,payload").eq("owner_id", ownerId).single();
  if (error) throw error;
  return { revision: data.revision, payload: validateLibrary(data.payload) };
}

export async function signInOwner(email: string, password: string) {
  const client = await getClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new Error("无法登录，请核对邮箱和密码。");
  try {
    await readSnapshot(data.user.id);
  } catch {
    await client.auth.signOut({ scope: "local" });
    throw new Error("此账号还未开通云同步。");
  }
}

export function useCloudLibrary() {
  const [connect, setConnect] = useState(() => {
    try { return Boolean(localStorage.getItem(authKey)); } catch { return false; }
  });
  const [session, setSession] = useState<Session | null>();
  const [data, setData] = useState<LibraryData>();
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const owner = session?.user.id;
  const state = useRef<{
    owner: string;
    snapshot?: Snapshot;
    pending: Mutation[];
    busy: boolean;
    refresh: boolean;
  }>(undefined);

  useEffect(() => {
    if (!connect) return;
    let stopped = false;
    let unsubscribe: (() => void) | undefined;
    void getClient().then(client => {
      if (stopped) return;
      const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => setSession(session));
      unsubscribe = () => subscription.unsubscribe();
    }).catch(() => setSession(null));
    return () => { stopped = true; unsubscribe?.(); };
  }, [connect]);

  const sync = useCallback(async () => {
    const current = state.current;
    if (!current || current.busy) return;
    current.busy = true;
    setError("");
    try {
      const client = await getClient();
      do {
        current.refresh = false;
        const latest = await readSnapshot(current.owner);
        if (state.current !== current) return;
        current.snapshot = latest;
        const batch = current.pending.slice();
        if (!batch.length) {
          setData(latest.payload);
          setDirty(false);
          continue;
        }
        const payload = batch.reduce(applyMutation, latest.payload);
        const { data, error } = await client.from("shelf_cloud")
          .update({ payload, revision: latest.revision + 1 })
          .eq("owner_id", current.owner).eq("revision", latest.revision).select("revision").maybeSingle();
        if (state.current !== current) return;
        if (error) throw error;
        if (!data) {
          await new Promise(resolve => window.setTimeout(resolve, 100));
          continue; // Another device won the write. Rebase onto its revision.
        }
        current.pending.splice(0, batch.length);
        current.snapshot = { revision: data.revision, payload };
        setData(current.pending.reduce(applyMutation, payload));
        setDirty(current.pending.length > 0);
      } while (state.current === current && (current.pending.length || current.refresh));
    } catch {
      if (state.current === current) setError("云端暂时无法连接");
    } finally {
      current.busy = false;
    }
  }, []);

  useEffect(() => {
    setData(undefined);
    setError("");
    setDirty(false);
    if (!owner) return;
    const current = { owner, pending: [], busy: false, refresh: false };
    state.current = current;
    const pull = () => { current.refresh = true; void sync(); };
    pull();
    let unsubscribe: (() => void) | undefined;
    void getClient().then(client => {
      if (state.current !== current) return;
      const channel = client.channel(`shelf:${owner}`).on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "shelf_cloud_signal", filter: `owner_id=eq.${owner}`,
      }, pull).subscribe(status => { if (status === "SUBSCRIBED") pull(); });
      unsubscribe = () => { void client.removeChannel(channel); };
    }).catch(() => {});
    // Load on return and poll as a fallback if a network blocks WebSockets.
    const timer = window.setInterval(() => { if (!document.hidden) pull(); }, 20000);
    window.addEventListener("focus", pull);
    window.addEventListener("online", pull);
    return () => {
      state.current = undefined;
      unsubscribe?.();
      window.clearInterval(timer);
      window.removeEventListener("focus", pull);
      window.removeEventListener("online", pull);
    };
  }, [owner, sync]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function save(before: LibraryData, after: LibraryData) {
    if (!state.current?.snapshot) throw new Error("云书架尚未加载。");
    state.current.pending.push({ before, after });
    setData(after);
    setDirty(true);
    void sync();
  }

  return { signedIn: Boolean(owner), checking: connect && session === undefined, activate: () => setConnect(true), data, error, dirty, save, retry: sync };
}
