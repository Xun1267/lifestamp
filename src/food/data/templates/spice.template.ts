import type { SpiceEntry } from "../../foodTypes";

/**
 * 香料图鉴空白词条模板（仅供复制使用，勿导入正式词条列表）。
 * 图片请放入 public/food/images/spices/ 目录，并通过 "/food/images/spices/..." 引用。
 */
export const SPICE_TEMPLATE: SpiceEntry = {
  id: "your-spice-slug", // 唯一标识，用于路由 #/food/spices/<id>
  name: "", // 中文名称（必填）
  nameEn: undefined, // 可选：英文或原文名称
  scientificName: undefined, // 可选：拉丁学名
  category: "植物香料", // 植物香料 / 新鲜香草 / 复合香料 / 酱料 / 发酵调味品 / 其他调味料
  origin: undefined, // 可选：主要产地
  botanicalSource: undefined, // 可选：植物部位与来源（如干燥果实、树皮、根茎）
  processingForm: undefined, // 可选：加工形态（整粒、研磨粉、发酵酱等）
  flavorProfile: undefined, // 可选：风味与香气描述
  usage: undefined, // 可选：常用烹饪方法与投料时机
  pairings: [], // 可选：常见搭配食材或菜系
  storage: undefined, // 可选：保存方法
  precautions: undefined, // 可选：使用注意事项
  image: undefined, // 可选：词条图片相对路径
  imageCredit: undefined, // 可选：图片来源与授权说明
  relatedRecipeIds: [], // 可选：关联的私房菜谱 id
  references: [
    // { label: "参考资料标题", url: "https://..." },
  ],
};
