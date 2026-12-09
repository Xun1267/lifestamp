import { readFile } from "node:fs/promises";
import { basename, dirname } from "node:path";
import type { Heading, Image, RootContent } from "mdast";
import remarkFrontmatter from "remark-frontmatter";
import remarkParse from "remark-parse";
import { unified } from "unified";
import type { Plugin } from "vite";
import { parse } from "yaml";
import type { PrivateRecipe, RecipeStep } from "../src/food/foodTypes";

type RecipeMetadata = Omit<PrivateRecipe, "id" | "ingredients" | "steps" | "tips" | "tastingNotes"> & {
  status?: "draft" | "published";
  ingredients?: Array<{
    group?: string;
    items: Array<Omit<PrivateRecipe["ingredients"][number], "group">>;
  }>;
  stepDetails?: Record<string, Pick<
    RecipeStep,
    | "durationSeconds"
    | "durationOptions"
    | "reminders"
    | "primaryMethodLabel"
    | "alternativeMethodLabel"
    | "photos"
    | "scienceIds"
  >>;
  researchNotes?: string[];
};

const markdown = unified().use(remarkParse).use(remarkFrontmatter, ["yaml"]);

function headingText(node: Heading) {
  return node.children.map(child => "value" in child ? child.value : "").join("").trim();
}

function standaloneImage(node: RootContent): Image | undefined {
  if (node.type === "paragraph" && node.children.length === 1 && node.children[0].type === "image") {
    return node.children[0];
  }
}

export function parseRecipeMarkdown(id: string, source: string): PrivateRecipe | undefined {
  const [frontmatter, ...body] = markdown.parse(source).children;
  if (frontmatter?.type !== "yaml") throw new Error("需要 YAML Front Matter。");
  const meta = parse(frontmatter.value) as RecipeMetadata | null;
  if (meta?.status === "draft") return;
  if (typeof meta?.title !== "string" || !meta.title.trim()) throw new Error("需要填写 title。");
  if (meta.servings !== undefined && (!Number.isInteger(meta.servings) || meta.servings < 1)) {
    throw new Error("基础份量需要填写正整数。");
  }

  const sections = new Map<string, RootContent[]>();
  let section: RootContent[] | undefined;
  for (const node of body) {
    if (node.type === "heading" && node.depth === 2) {
      section = [];
      sections.set(headingText(node), section);
    } else {
      section?.push(node);
    }
  }

  const content = (nodes: RootContent[]) => nodes
    .map(node => source.slice(node.position!.start.offset, node.position!.end.offset))
    .join("\n\n").trim();

  const steps: RecipeStep[] = [];
  const stepIds = new Set<string>();
  let phase: string | undefined;
  const stepNodes = sections.get("制作步骤") ?? [];
  const hasPhases = stepNodes.some(node => node.type === "heading" && node.depth === 4);
  let pending: { heading: string; nodes: RootContent[]; phase?: string } | undefined;

  function finishStep() {
    if (!pending) return;
    const [, title, stepId] = pending.heading.match(/^(.*?)(?:\s+\{#([a-z0-9-]+)\})?$/i)!;
    if (stepId) {
      if (stepIds.has(stepId)) throw new Error(`步骤 ID 重复：${stepId}`);
      stepIds.add(stepId);
    }
    const details = stepId ? meta?.stepDetails?.[stepId] : undefined;
    const durationOptions = details?.durationOptions;
    if (durationOptions !== undefined) {
      if (!Array.isArray(durationOptions) || durationOptions.length === 0) {
        throw new Error(`步骤 ${stepId} 的 durationOptions 不能为空。`);
      }
      for (const option of durationOptions) {
        if (!option?.label?.trim() || !Number.isInteger(option.seconds) || option.seconds <= 0) {
          throw new Error(`步骤 ${stepId} 的计时选项格式无效。`);
        }
      }
    }
    const duration = details?.durationSeconds ?? durationOptions?.[0]?.seconds;
    if (duration !== undefined && (!Number.isInteger(duration) || duration <= 0)) {
      throw new Error(`步骤 ${stepId} 的计时需要填写正整数秒数。`);
    }
    const reminders = details?.reminders;
    if (reminders !== undefined) {
      for (const reminder of reminders) {
        if (!reminder?.text?.trim() || !Number.isInteger(reminder.atSeconds) || reminder.atSeconds <= 0) {
          throw new Error(`步骤 ${stepId} 的计时提醒格式无效。`);
        }
      }
    }

    const altIndex = pending.nodes.findIndex(node => node.type === "heading" && node.depth === 5);
    const primaryNodes = altIndex >= 0 ? pending.nodes.slice(0, altIndex) : pending.nodes;
    const altHeading = altIndex >= 0 ? headingText(pending.nodes[altIndex] as Heading) : undefined;
    const altNodes = altIndex >= 0 ? pending.nodes.slice(altIndex + 1) : [];

    const photos = [...(details?.photos ?? [])];
    const prose: RootContent[] = [];
    for (const node of primaryNodes) {
      const image = standaloneImage(node);
      if (image) photos.push({ src: image.url, caption: image.title || image.alt || undefined });
      else prose.push(node);
    }
    const text = content(prose);
    if (!title.trim() || !text) throw new Error(`步骤「${title}」需要标题及正文。`);
    const altText = content(altNodes);
    const alternative = altHeading && altText ? { title: altHeading, text: altText } : undefined;
    steps.push({
      title: title.trim(),
      phase: pending.phase,
      text,
      photos,
      durationSeconds: duration,
      durationOptions,
      reminders,
      primaryMethodLabel: details?.primaryMethodLabel,
      alternativeMethodLabel: details?.alternativeMethodLabel,
      alternative,
      scienceIds: details?.scienceIds,
    });
  }

  for (const node of stepNodes) {
    if (node.type === "heading" && node.depth === (hasPhases ? 4 : 3)) {
      finishStep();
      pending = { heading: headingText(node), nodes: [], phase };
    } else if (hasPhases && node.type === "heading" && node.depth === 3) {
      finishStep();
      pending = undefined;
      phase = headingText(node);
    } else if (pending) {
      pending.nodes.push(node);
    } else {
      throw new Error("制作步骤正文需要放在步骤标题下。");
    }
  }
  finishStep();

  if (!steps.length) throw new Error("需要在「## 制作步骤」下填写至少一个步骤。");
  for (const key of Object.keys(meta.stepDetails ?? {})) {
    if (!stepIds.has(key)) throw new Error(`stepDetails 找不到步骤 ID：${key}`);
  }
  const tips = (sections.get("烹饪要点") ?? []).flatMap(node => node.type === "list"
    ? node.children.map(item => content(item.children))
    : [content([node])]);
  const { status: _status, ingredients, stepDetails: _details, researchNotes: _notes, ...fields } = meta;
  return {
    ...fields,
    id,
    categories: meta.categories ?? [],
    ingredients: (ingredients ?? []).flatMap(group => group.items.map(item => ({ ...item, group: group.group }))),
    steps,
    tips,
    tastingNotes: content(sections.get("风味记录") ?? sections.get("风味") ?? []) || undefined,
  };
}

export function recipeMarkdown(): Plugin {
  return {
    name: "larder-recipe-markdown",
    enforce: "pre",
    async load(id) {
      if (!id.endsWith("/recipe.md?recipe")) return;
      const file = id.slice(0, -"?recipe".length);
      try {
        this.addWatchFile(file);
        const recipe = parseRecipeMarkdown(basename(dirname(file)), await readFile(file, "utf8"));
        if (!recipe) return "export default undefined";

        const images = new Map<string, string>();
        const assignments: string[] = [];
        function bundlePhoto(src: string, property: string) {
          if (!/^images\/(?:[^/]+\/)*[^/]+\.(?:avif|gif|jpe?g|png|webp)$/i.test(src)
            || src.split("/").some(segment => segment === "." || segment === "..")) {
            throw new Error(`图片需要引用本菜谱 images/ 目录：${src}`);
          }
          let binding = images.get(src);
          if (!binding) {
            binding = `photo${images.size}`;
            images.set(src, binding);
          }
          assignments.push(`recipe.${property} = ${binding};`);
        }

        if (recipe.photo) bundlePhoto(recipe.photo, "photo");
        recipe.steps.forEach((step, index) => step.photos?.forEach((photo, photoIndex) =>
          bundlePhoto(photo.src, `steps[${index}].photos[${photoIndex}].src`)));
        recipe.cookingLogs?.forEach((log, index) => log.photos?.forEach((photo, photoIndex) =>
          bundlePhoto(photo.src, `cookingLogs[${index}].photos[${photoIndex}].src`)));

        return [
          ...[...images].map(([src, binding]) => `import ${binding} from ${JSON.stringify(`./${src}?url`)};`),
          `const recipe = ${JSON.stringify(recipe)};`,
          ...assignments,
          "export default recipe;",
        ].join("\n");
      } catch (error) {
        this.error(`${file}: ${error instanceof Error ? error.message : String(error)}`);
      }
    },
  };
}
