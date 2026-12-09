import { useRef, useState, type ChangeEvent } from "react";
import { downloadBackup, imageSources, MAX_BACKUP_BYTES, parseBackup, serializeBackup, verifyImages } from "./backup";
import type { LibraryData } from "./types";

export function BackupPanel({ library, onImport }: { library: LibraryData; onImport: (data: LibraryData) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<ReturnType<typeof parseBackup>>();

  async function exportData() {
    setBusy(true); setError(""); setMessage("");
    try {
      const contents = serializeBackup(library);
      await verifyImages(library);
      downloadBackup(contents);
      setMessage("备份已生成，包含封面和笔记图片。");
    } catch (error) { setError(error instanceof Error ? error.message : "导出失败，请重试"); }
    finally { setBusy(false); }
  }

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true); setError(""); setMessage(""); setPending(undefined);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error("备份文件超过 40 MB，无法导入");
      const backup = parseBackup(await file.text());
      await verifyImages(backup.data);
      setPending(backup);
    } catch (error) { setError(error instanceof Error ? error.message : "无法读取这份备份"); }
    finally { setBusy(false); }
  }

  function restore() {
    if (!pending) return;
    try {
      onImport(pending.data);
      setPending(undefined);
      setMessage(pending.data.screenings ? "恢复完成，书籍和影视记录已同步。" : "恢复完成，书籍、图片和阅读信息已同步。");
      setError("");
    } catch { setError("设备存储空间不足或不可用，未覆盖当前书架。请释放空间后重试。"); }
  }

  return <section className="backup-panel" aria-label="备份与迁移" aria-busy={busy}>
    <div className="backup-overview">
      <div><h2>备份与迁移</h2><p>将备份文件传到另一台设备，再在这里导入。</p></div>
      <div className="backup-actions">
        <button className="text-button" disabled={busy} onClick={() => void exportData()}>导出备份</button>
        <button className="text-button" disabled={busy} onClick={() => input.current?.click()}>导入备份</button>
        <input ref={input} hidden type="file" accept=".json,application/json" aria-label="选择备份文件" onChange={event => void selectFile(event)} />
      </div>
    </div>
    <p className="backup-scope">包含书架、阅读笔记、影视记录和已上传的图片。在线检索的封面和海报以链接保存。</p>
    {busy ? <p role="status">正在校验数据与图片…</p> : null}
    {pending ? <div className="restore-preview" role="region" aria-label="确认恢复备份">
      <h3>确认恢复</h3>
      <p>{pending.data.works.length} 本书 · {pending.data.readingRecords.length} 条阅读记录 · {imageSources(pending.data).length} 张图片</p>
      {pending.exportedAt && !Number.isNaN(Date.parse(pending.exportedAt)) ? <p>备份时间：{new Date(pending.exportedAt).toLocaleString("zh-CN")}</p> : null}
      <p>将替换本设备的全部书架数据（当前 {library.works.length} 本），不会合并。建议先导出当前备份。</p>
      {pending.data.screenings ? <p>同时替换影视记录（备份有 {pending.data.screenings.length} 部）。</p> : <p>这份备份仅恢复书籍，现有影视记录会保留。</p>}
      <div className="form-actions">
        <button disabled={busy} onClick={() => setPending(undefined)}>取消</button>
        <button disabled={busy} className="primary-button" onClick={restore}>确认覆盖并恢复</button>
      </div>
    </div> : null}
    {error ? <p className="backup-error" role="alert">{error}</p> : null}
    {message ? <p className="backup-success" role="status">{message}</p> : null}
  </section>;
}
