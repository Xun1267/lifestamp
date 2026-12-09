import ingredientsMapRaw from "./ingredientsZh.json";

const ingredientsMap: Record<string, string> = ingredientsMapRaw;

const EXTRA_FORKUE_TOKENS: Record<string, string> = {
  water: "清水",
  salt: "盐",
  "kosher salt": "粗粒海盐",
  "sea salt": "海盐",
  "black pepper": "黑胡椒",
  "freshly ground black pepper": "现磨黑胡椒",
  "olive oil": "橄榄油",
  "extra-virgin olive oil": "特级初榨橄榄油",
  "vegetable oil": "植物油",
  "canola oil": "菜籽油",
  "neutral oil": "中性植物油",
  "garlic cloves": "大蒜瓣",
  "cloves garlic": "大蒜",
  "butter": "黄油",
  "whole milk": "全脂牛奶",
  "heavy whipping cream": "淡奶油",
  "chicken thighs": "鸡腿",
  "chicken breasts": "鸡胸肉",
  "ground beef": "牛肉馅",
  "ground pork": "猪肉馅",
  "ground lamb": "羊肉馅",
  "ground cumin": "孜然粉",
  "ground coriander": "芫荽籽粉",
  "ground turmeric": "姜黄粉",
  "ground cinnamon": "肉桂粉",
  "ground nutmeg": "肉豆蔻粉",
  "ground cardamom": "豆蔻粉",
  "ground ginger": "干姜粉",
  "ground allspice": "多香果粉",
  "smoked paprika": "烟熏甜红椒粉",
  "chili powder": "辣椒粉",
  "red pepper flakes": "干辣椒碎",
  "granulated sugar": "白砂糖",
  "brown sugar": "红糖",
  "all-purpose flour": "中筋面粉",
  "soy sauce": "酱油",
  "green onions": "葱花",
  "scallions": "香葱",
  "tomatoes": "番茄",
  "cherry tomatoes": "樱桃番茄",
  "canned tomatoes": "罐装番茄",
  "crushed tomatoes": "番茄碎罐头",
  "onions": "洋葱",
  "carrots": "胡萝卜",
  "potatoes": "土豆",
  "russet potatoes": "黄褐淀粉土豆",
  "eggs": "鸡蛋",
  "egg": "鸡蛋",
  "lemon": "柠檬",
  "lime": "青柠",
  "fresh parsley": "新鲜欧芹",
  "fresh cilantro": "新鲜香菜",
  "fresh ginger": "鲜生姜",
  "fresh basil": "鲜罗勒",
  "bay leaves": "月桂叶",
  "lemon juice": "柠檬汁",
  "lime juice": "青柠汁",
  "orange zest": "橙皮屑",
  "long-grain white rice": "长粒白米",
  "frozen peas": "冷冻青豆",
  "baby spinach": "嫩菠菜叶",
  "vegetable broth": "蔬菜清汤",
  "vegetable stock": "蔬菜高汤",
  "celery stalks": "西芹杆",
  "cheddar": "切达奶酪",
  "cream cheese": "奶油奶酪",
  "parmesan cheese": "帕玛森奶酪",
  "apple cider vinegar": "苹果醋",
  "maple syrup": "枫糖浆",
  "cremini mushrooms": "棕蘑菇",
  "dill pickles": "莳萝酸黄瓜",
  "butternut squash": "奶油南瓜",
  "red chile": "红辣椒",
  "red chili": "红辣椒",
  "tortillas": "墨西哥卷饼皮",
  "sesame oil": "芝麻香油",
  "garlic powder": "大蒜粉",
  "onion powder": "洋葱粉",
  "dried oregano": "干牛至",
  "dried thyme": "干百里香",
  "paprika": "甜红椒粉",
  "cayenne": "卡宴辣椒粉",
  "honey": "蜂蜜",
  "tomato paste": "浓缩番茄膏",
  "coconut milk": "椰奶",
  "heavy cream": "淡奶油",
  "sour cream": "酸奶油",
  "parmesan": "帕玛森奶酪",
  "mozzarella": "马苏里拉奶酪",
  "rice vinegar": "米醋",
  "baking powder": "泡打粉",
  "baking soda": "小苏打",
  "cornstarch": "玉米淀粉",
  "bread crumbs": "面包糠",
  "chicken broth": "鸡清汤",
  "chicken stock": "鸡高汤",
  "beef broth": "牛清汤",
  "beef stock": "牛肉高汤",
};

const UNIT_ZH: Record<string, string> = {
  tsp: "茶匙",
  teaspoon: "茶匙",
  teaspoons: "茶匙",
  tbsp: "汤匙",
  tablespoon: "汤匙",
  tablespoons: "汤匙",
  cup: "杯",
  cups: "杯",
  oz: "盎司",
  ounce: "盎司",
  ounces: "盎司",
  lb: "磅",
  lbs: "磅",
  pound: "磅",
  pounds: "磅",
  g: "克",
  gram: "克",
  grams: "克",
  kg: "千克",
  ml: "毫升",
  l: "升",
  clove: "瓣",
  cloves: "瓣",
  can: "罐",
  cans: "罐",
  bunch: "把",
  bunches: "把",
  sprig: "枝",
  sprigs: "枝",
  pinch: "撮",
  handful: "把",
  slice: "片",
  slices: "片",
  piece: "块",
  pieces: "块",
};

function lookupIngredientToken(raw: string): string | undefined {
  const key = raw.trim().toLowerCase();
  if (!key) return undefined;
  return (
    ingredientsMap[key] ??
    EXTRA_FORKUE_TOKENS[key] ??
    (key.endsWith("es") ? ingredientsMap[key.slice(0, -2)] ?? EXTRA_FORKUE_TOKENS[key.slice(0, -2)] : undefined) ??
    (key.endsWith("s") ? ingredientsMap[key.slice(0, -1)] ?? EXTRA_FORKUE_TOKENS[key.slice(0, -1)] : undefined)
  );
}

export function translateCopperIngredient(raw: string): string | undefined {
  return lookupIngredientToken(raw);
}

/**
 * Translate a Forkue ingredient line (which includes quantity, unit, item, and prep notes)
 * into readable Chinese while preserving quantities cleanly, or undefined if the core item
 * is unknown in the verified dictionary.
 */
export function translateIngredientLine(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const direct = lookupIngredientToken(trimmed);
  if (direct) return direct;

  // Match optional leading quantity + optional unit (must end with whitespace!) + ingredient core
  const match = trimmed.match(
    /^([\d¼½¾⅓⅔⅛⅜⅝⅞/.\-\s]+)?\s*(?:(teaspoons?|tablespoons?|tbsp|tsp|cups?|ounces?|oz|pounds?|lbs?|grams?|kg|ml|g|l|cloves?|cans?|bunche?s?|sprigs?|pinch|handful|slices?|pieces?)\s+)?(.+)$/i,
  );
  if (!match) return undefined;
  const qty = (match[1] || "").trim();
  const unit = (match[2] || "").toLowerCase();
  const rest = (match[3] || "").trim();
  const head = rest.split(",")[0].replace(/^of\s+/i, "").trim();
  const cleanedHead = head
    .replace(/^(large|medium|small|fresh|dried|finely chopped|chopped|sliced|minced|grated|ripe|whole|peeled)\s+/i, "")
    .trim();
  const headZh =
    lookupIngredientToken(head) ??
    lookupIngredientToken(cleanedHead);
  if (!headZh) return undefined;
  const unitZh = unit ? UNIT_ZH[unit] ?? unit : "";
  const qtyPart = qty ? `${qty}${unitZh ? ` ${unitZh}` : ""}` : unitZh;
  return qtyPart ? `${headZh}（${qtyPart}）` : headZh;
}
