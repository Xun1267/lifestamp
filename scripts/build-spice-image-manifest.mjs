import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const spices = JSON.parse(await readFile(path.join(root, "src/food/data/wiki/spices.json"), "utf8"));

/**
 * Hand-curated, entity-verified Wikimedia Commons manifest for all 100 spices.
 * Every Commons filename was obtained exclusively from the spice's verified Wikipedia
 * articles (en/zh/de/fr) or Wikidata P18/P373 category, never by name-similarity guessing.
 */
const specs = {
  cumin: [
    { role: "culinary", form: "whole", label: "孜然粒（整粒）", filename: "Cumin_seed_whole.JPG" },
    { role: "culinary", form: "ground", label: "孜然粉（研磨）", filename: "Cumin_powder_(35).jpg" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/cumin.jpg" },
  ],
  "black-pepper": [
    { role: "culinary", form: "whole", label: "黑胡椒粒（整粒）", filename: "Black_Pepper.jpg" },
    { role: "culinary", form: "ground", label: "黑胡椒粉（研磨）", filename: "Ground_black_pepper.jpg" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/black-pepper.jpg" },
  ],
  "white-pepper": [
    { role: "culinary", form: "whole", label: "白胡椒粒（整粒）", filename: "White_Peppercorns.jpg" },
    { role: "culinary", form: "ground", label: "白胡椒粉（研磨）", filename: "202408_附著調味罐頂部的白胡椒粉.jpg" },
  ],
  cinnamon: [
    { role: "culinary", form: "whole", label: "肉桂卷（桂皮）", filename: "Baton_de_cannelle.jpg" },
    { role: "culinary", form: "ground", label: "肉桂条与肉桂粉", filename: "Cinnamomum_verum_spices.jpg" },
    { role: "illustration", label: "植物学插画", filename: "Cinnamomum_verum_-_Köhler–s_Medizinal-Pflanzen-182.jpg" },
  ],
  cassia: [
    { role: "culinary", form: "whole", label: "干燥桂皮（中式桂皮）", filename: "Cassia_sticks.jpg" },
    { role: "culinary", form: "dried", label: "桂皮干块", filename: "Cassia_bark,_Nepal_1.jpg" },
    { role: "botanical", label: "桂皮树干采剥", filename: "Cassia_bark_stripped_away_-_spice_plantation,_outside_Stone_Town,_Zanzibar,_Tanzania_(8868687649).jpg" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/cassia.jpg" },
  ],
  clove: [
    { role: "culinary", form: "whole", label: "干丁香花蕾（整粒）", filename: "Cengkih.jpg" },
    { role: "botanical", label: "植株与花蕾", filename: "Bali,_plantas_1998_02.jpg" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/clove.jpg" },
  ],
  nutmeg: [
    { role: "culinary", form: "whole", label: "肉豆蔻果仁（整颗）", filename: "Nutmeg_p1160003.jpg" },
    { role: "culinary", form: "ground", label: "肉豆蔻粉（研磨）", filename: "Biji_Pala_Bubuk.jpg" },
    { role: "illustration", label: "植物学插画", filename: "Myristica_fragrans_-_Köhler–s_Medizinal-Pflanzen-097.jpg" },
  ],
  mace: [
    { role: "culinary", form: "dried", label: "肉豆蔻衣（干假种皮）", filename: "Mace_(জয়িত্রি).JPG" },
    { role: "botanical", label: "鲜果与红色假种皮", filename: "Nutmeg_fruit_seed_and_aril.jpg" },
  ],
  "star-anise": [
    { role: "culinary", form: "whole", label: "干八角（整颗）", filename: "Guangxi_red_star_anise.jpg" },
    { role: "culinary", form: "dried", label: "八角果荚与种子", filename: "Dried_Star_Anise_Fruit_Seeds.jpg" },
    { role: "botanical", label: "新鲜八角果实", filename: "Illicium_verum_1zz.jpg" },
  ],
  anise: [
    { role: "culinary", form: "whole", label: "茴芹籽（整粒）", filename: "Adas_Manis.jpg" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/anise.jpg" },
  ],
  fennel: [
    { role: "culinary", form: "whole", label: "小茴香籽（整粒）", filename: "Fennel_seed.jpg" },
    { role: "culinary", form: "fresh", label: "新鲜茴香球茎", filename: "Fennel_bulb.jpg" },
  ],
  coriander: [
    { role: "culinary", form: "fresh", label: "新鲜香菜叶", filename: "A_scene_of_Coriander_leaves.JPG" },
    { role: "culinary", form: "whole", label: "干芫荽籽（整粒）", filename: "Coriander_Seeds.jpg" },
    { role: "culinary", form: "ground", label: "芫荽籽与芫荽粉", filename: "Echter_Koriander_(ganz_und_gemahlen).jpg" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/coriander.jpg" },
  ],
  caraway: [
    { role: "culinary", form: "whole", label: "葛缕子籽（整粒）", filename: "CarawaySeeds.jpg" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/caraway.jpg" },
  ],
  cardamom: [
    { role: "culinary", form: "whole", label: "小豆蔻荚与籽", filename: "Elettaria_cardamomum_Capsules_and_seeds.jpg" },
    { role: "illustration", label: "植物学插画", filename: "Elettaria_cardamomum_-_Köhler–s_Medizinal-Pflanzen-057.jpg" },
  ],
  "black-cardamom": [
    { role: "culinary", form: "whole", label: "南亚黑豆蔻干荚", filename: "BlackCardamom.jpg" },
    { role: "culinary", form: "dried", label: "烟熏黑豆蔻干荚", filename: "Black_cardamom_pods.jpg" },
  ],
  turmeric: [
    { role: "culinary", form: "fresh", label: "鲜姜黄根茎与姜黄粉", filename: "Curcuma_longa_roots.jpg" },
    { role: "culinary", form: "ground", label: "姜黄粉（研磨）", filename: "Turmeric-powder.jpg" },
    { role: "illustration", label: "植物学插画", filename: "Curcuma_longa_-_Köhler–s_Medizinal-Pflanzen-199.jpg" },
  ],
  ginger: [
    { role: "culinary", form: "fresh", label: "鲜姜块", filename: "Ginger_rhizome.jpg" },
    { role: "culinary", form: "dried", label: "干姜片", filename: "Dried_ginger_slices.jpg" },
    { role: "botanical", label: "生姜田间植株", filename: "Ginger_-_ഇഞ്ചി_03.JPG" },
    { role: "illustration", label: "植物学插画", filename: "Zingiber_officinale_-_Köhler–s_Medizinal-Pflanzen-146.jpg" },
  ],
  galangal: [
    { role: "culinary", form: "fresh", label: "鲜高良姜根茎", filename: "Galangal_ready_for_preparation.png" },
    { role: "botanical", label: "高良姜切片与植株", filename: "Galangal.web.jpg" },
  ],
  saffron: [
    { role: "culinary", form: "dried", label: "藏红花花丝", filename: "Saffron_-_premium_spice.jpg" },
    { role: "culinary", form: "other", label: "藏红花零售小罐装", filename: "Safran-Weinviertel_Niederreiter_2_Gramm_8285.jpg" },
  ],
  sumac: [
    { role: "culinary", form: "ground", label: "漆树粉（研磨成品）", filename: "Sumak_powder.JPG" },
    { role: "botanical", label: "漆树果穗原貌", filename: "Sumac_fruit_cluster_in_snowfall.jpg" },
  ],
  allspice: [
    { role: "culinary", form: "whole", label: "多香果干果（整粒）", filename: "AllspiceBowl.JPG" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/allspice.jpg" },
  ],
  juniper: [
    { role: "culinary", form: "dried", label: "干燥食用杜松子", filename: "Dried_Juniper_Berries.jpg" },
    { role: "culinary", form: "whole", label: "压碎干杜松子", filename: "Juniperi_pseudo-fructus_196159.jpg" },
    { role: "botanical", label: "枝头杜松果（带针叶）", filename: "Juniperus_communis_cones.jpg" },
    { role: "botanical", label: "树枝生果原貌", filename: "Juniperus_communis_fruits_-_Keila.jpg" },
  ],
  fenugreek: [
    { role: "culinary", form: "whole", label: "葫芦巴籽（整粒）", filename: "Fenugreek_in_a_Heart_Shaped_Dish_(50191695161).jpg" },
    { role: "culinary", form: "dried", label: "干葫芦巴叶（Kasuri Methi）", filename: "Dried_leaves_of_Fenugreek-Kasuri_Methi.jpg" },
    { role: "culinary", form: "fresh", label: "新鲜葫芦巴叶", filename: "Aesthetic_bunch_of_fenugreek_greens.jpg" },
  ],
  nigella: [
    { role: "culinary", form: "whole", label: "黑种草籽（整粒）", filename: "Nigella_Sativa_Seed.jpg" },
    { role: "culinary", form: "ground", label: "黑种草籽粉", filename: "Black_seed_powder.jpg" },
    { role: "illustration", label: "植物学插画", filename: "Nigella_sativa_-_Köhler–s_Medizinal-Pflanzen-227.jpg" },
  ],
  "poppy-seed": [
    { role: "culinary", form: "whole", label: "罂粟籽（烘焙用）", filename: "Poppy_seeds.jpg" },
  ],
  sesame: [
    { role: "culinary", form: "whole", label: "白芝麻粒", filename: "Sa_white_sesame_seeds.jpg" },
    { role: "culinary", form: "other", label: "白芝麻与黑芝麻", filename: "Sesame.JPG" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/sesame.jpg" },
  ],
  vanilla: [
    { role: "culinary", form: "whole", label: "干燥香草荚", filename: "Vanilla_6beans.JPG" },
    { role: "culinary", form: "liquid", label: "香草精（提取液）", filename: "VanillaExtract.png" },
    { role: "botanical", label: "香草兰花", filename: "Vanilla_planifolia_(6998639597).jpg" },
  ],
  tonka: [
    { role: "culinary", form: "whole", label: "零陵香豆（整颗）", filename: "Tonka_Beans.jpg" },
  ],
  "grains-paradise": [
    { role: "culinary", form: "whole", label: "天堂椒籽（整粒）", filename: "Grains_of_paradise_(Aframomum_melegueta).jpg" },
  ],
  "long-pepper": [
    { role: "culinary", form: "whole", label: "干荜茇果穗", filename: "Dipli.jpg" },
    { role: "botanical", label: "荜茇叶与果实", filename: "Blätter_und_Früchte_vom_Langen_Pfeffer,_Piper_Longum.jpg" },
  ],
  "sichuan-pepper": [
    { role: "culinary", form: "whole", label: "汉源红花椒粒（整粒）", existingLocal: "/food/images/wiki/sichuan-pepper.jpg" },
  ],
  cubeb: [
    { role: "culinary", form: "whole", label: "干爪哇胡椒（整粒）", filename: "Cubeb.JPG" },
  ],
  annatto: [
    { role: "culinary", form: "whole", label: "胭脂树籽成品", filename: "Mercado_de_Pacajus_-_colorau.jpg" },
    { role: "botanical", label: "新鲜开裂果荚", filename: "Bixa_orellana_fruit_open.jpg" },
  ],
  asafoetida: [
    { role: "culinary", form: "other", label: "阿魏树脂块", filename: "Asafoetida2.jpg" },
  ],
  liquorice: [
    { role: "culinary", form: "dried", label: "干甘草根", filename: "Glycyrrhiza_glabra_(liquorice),_roots_(SaatPilot).jpg" },
  ],
  thyme: [
    { role: "culinary", form: "fresh", label: "新鲜百里香枝叶", existingLocal: "/food/images/wiki/thyme.jpg" },
    { role: "botanical", label: "田间百里香", filename: "Agriculture_Research_Service_(ARS)_(8411805215).jpg" },
  ],
  oregano: [
    { role: "culinary", form: "dried", label: "干牛至碎叶", filename: "Oregano_(অরেগানো).JPG" },
    { role: "culinary", form: "fresh", label: "新鲜牛至叶束", filename: "S_oregano.png" },
    { role: "botanical", label: "花序原貌", existingLocal: "/food/images/wiki/oregano.jpg" },
  ],
  basil: [
    { role: "culinary", form: "fresh", label: "新鲜罗勒叶", filename: "Albahaca_basilic_hojas_pesto.jpg" },
    { role: "botanical", label: "植株原貌", existingLocal: "/food/images/wiki/basil.jpg" },
  ],
  rosemary: [
    { role: "culinary", form: "fresh", label: "新鲜迷迭香嫩枝", filename: "Rosemary_white_bg.jpg" },
    { role: "botanical", label: "开花植株原貌", existingLocal: "/food/images/wiki/rosemary.jpg" },
  ],
  sage: [
    { role: "culinary", form: "fresh", label: "新鲜鼠尾草叶", filename: "Big_sage_leaf.jpg" },
    { role: "botanical", label: "鼠尾草植株", filename: "Sage_-_Salvia_officinalis.jpg" },
  ],
  parsley: [
    { role: "culinary", form: "fresh", label: "切碎的鲜欧芹叶", filename: "Chopping_parsley-01.jpg" },
    { role: "botanical", label: "平叶欧芹", filename: "Parsley_Flat.jpg" },
  ],
  dill: [
    { role: "culinary", form: "fresh", label: "采摘鲜莳萝叶", filename: "Fresh_Dill_Leaves.JPG" },
    { role: "culinary", form: "whole", label: "莳萝籽", filename: "Anethum_graveolens_seeds.JPG" },
    { role: "botanical", label: "田间开花植株", filename: "Dill_Anethum_graveolens.jpg" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/dill.jpg" },
  ],
  tarragon: [
    { role: "culinary", form: "dried", label: "干龙蒿叶（调味罐装）", filename: "Tarragon_spice.jpg" },
    { role: "culinary", form: "fresh", label: "新鲜龙蒿枝叶", filename: "Artemisia_dracunculus_(tarragon),_closer_view_of_the_narrow_tarragon_leaves_(SaatPilot).jpg" },
    { role: "illustration", label: "植物学插画", existingLocal: "/food/images/wiki/tarragon.jpg" },
  ],
  chervil: [
    { role: "culinary", form: "fresh", label: "集市鲜细叶芹", filename: "Farmer's_Market_-_Chervil_(3497853296).jpg" },
    { role: "illustration", label: "植物学插画", filename: "Illustration_Anthriscus_cerefolium0.jpg" },
  ],
  marjoram: [
    { role: "culinary", form: "dried", label: "干墨角兰瓶装", filename: "Majoram_spice.jpg" },
    { role: "botanical", label: "墨角兰植株", filename: "Majeranek2.jpg" },
  ],
  mint: [
    { role: "culinary", form: "fresh", label: "新鲜薄荷叶", filename: "Mint-leaves-2007.jpg" },
  ],
  peppermint: [
    { role: "culinary", form: "fresh", label: "新鲜胡椒薄荷茎叶", filename: "Pieds_de_menthe_poivrée_avec_racines,_feuilles_et_tiges_lavés.jpg" },
    { role: "illustration", label: "植物学插画", filename: "Mentha_×_piperita_-_Köhler–s_Medizinal-Pflanzen-095.jpg" },
  ],
  spearmint: [
    { role: "culinary", form: "fresh", label: "鲜留兰香叶束", filename: "FreshMint.jpg" },
  ],
  "bay-leaf": [
    { role: "culinary", form: "dried", label: "干月桂叶（香叶）", filename: "Bay_Leaves.JPG" },
    { role: "culinary", form: "fresh", label: "新鲜月桂叶片", filename: "Laurus_nobilis_leaves.png" },
  ],
  lemongrass: [
    { role: "culinary", form: "fresh", label: "采收鲜香茅茎", filename: "Cymbopogon_flexuosus_(East_Indian_lemongrass),_harvested_stalks_(SaatPilot).jpg" },
    { role: "culinary", form: "dried", label: "干燥香茅束", filename: "Dried_lemon_grasses.jpg" },
    { role: "botanical", label: "成株柠檬草", filename: "Growing_Lemongrass.jpg" },
  ],
  "makrut-lime": [
    { role: "culinary", form: "fresh", label: "泰国柠檬叶（双叶）", filename: "Citrus_hystrix_leaf.jpg" },
    { role: "botanical", label: "箭叶橙果实与叶片", filename: "C_hystrix_kaffir_lime_leaves.jpg" },
    { role: "botanical", label: "盆栽植株", filename: "Citrus_hystrix_-_Thai_lime.jpg" },
  ],
  "curry-leaf": [
    { role: "culinary", form: "fresh", label: "采摘新鲜咖喱叶", filename: "Curry_Leaves_(5194454978).jpg" },
    { role: "culinary", form: "dried", label: "干燥咖喱叶", filename: "CIC_Farm_Hingurakgoda_(Sri_Lanka)_en2015_(5).jpg" },
    { role: "botanical", label: "咖喱叶植株", filename: "A_Curry_leaf_plant.JPG" },
  ],
  shiso: [
    { role: "culinary", form: "fresh", label: "新鲜紫苏叶", filename: "Perilla_frutescens_frutescens_732814283.jpg" },
  ],
  lovage: [
    { role: "culinary", form: "fresh", label: "市集鲜独活草叶", filename: "2018.11.20_Two_Ribbed_Winter_Cucurbita_Squashes_Pumpkins_and_Lovage_Leaves_on_Gomel_Market.jpg" },
    { role: "botanical", label: "植株原貌", filename: "Liebstöckel.JPG" },
  ],
  savory: [
    { role: "culinary", form: "dried", label: "干香薄荷碎叶", filename: "Bohnenkraut_(Saturea)_getrocknetes_Gewürzkraut.-Josef_Schlaghecken.jpg" },
    { role: "botanical", label: "植株原貌", existingLocal: "/food/images/wiki/savory.jpg" },
  ],
  "lemon-balm": [
    { role: "culinary", form: "dried", label: "干燥香蜂草叶", filename: "Melissae_folium_005179.jpg" },
    { role: "botanical", label: "庭院香蜂草植株", filename: "Lemon_balm_plant.jpg" },
  ],
  chives: [
    { role: "culinary", form: "fresh", label: "切碎的鲜细香葱", filename: "Kräuterschere-0861.jpg" },
    { role: "culinary", form: "whole", label: "整束细香葱", filename: "Ciboulette.JPG" },
  ],
  "garlic-chives": [
    { role: "culinary", form: "fresh", label: "切段鲜韭菜", filename: "Cut_Garlic_Chives.jpg" },
    { role: "botanical", label: "韭菜开花植株", filename: "Allium_tuberosum_-_02.jpg" },
  ],
  paprika: [
    { role: "culinary", form: "ground", label: "红椒粉（研磨成品）", existingLocal: "/food/images/wiki/paprika.jpg" },
  ],
  cayenne: [
    { role: "culinary", form: "ground", label: "卡宴辣椒粉", filename: "Cayenne_Pepper.jpg" },
    { role: "culinary", form: "whole", label: "市集卡宴红椒", filename: "Cayenne_Pepper_at_the_market.jpg" },
  ],
  jalapeno: [
    { role: "culinary", form: "fresh", label: "新鲜墨西哥辣椒", filename: "20180803-AMS-LSC-0101_(28954648187).jpg" },
  ],
  habanero: [
    { role: "culinary", form: "fresh", label: "新鲜哈瓦那辣椒", filename: "Habanero.jpg" },
  ],
  poblano: [
    { role: "culinary", form: "fresh", label: "新鲜波布拉诺辣椒", existingLocal: "/food/images/wiki/poblano.jpg" },
  ],
  chipotle: [
    { role: "culinary", form: "dried", label: "烟熏干辣椒（整颗）", filename: "Capsicum_annuum_chipotle_dried.jpg" },
  ],
  "aleppo-pepper": [
    { role: "culinary", form: "flake", label: "阿勒颇辣椒碎", existingLocal: "/food/images/wiki/aleppo-pepper.jpg" },
  ],
  "chili-powder": [
    { role: "culinary", form: "ground", label: "辣椒粉（研磨成品）", existingLocal: "/food/images/wiki/chili-powder.jpg" },
    { role: "culinary", form: "flake", label: "安丘干辣椒粉", filename: "Anchochilipowder.JPG" },
  ],
  "five-spice": [
    { role: "culinary", form: "blend", label: "五香粉罐装成品", existingLocal: "/food/images/wiki/five-spice.jpg" },
    { role: "culinary", form: "whole", label: "五香粉及组成整料", filename: "Five_spices_detailed.jpg" },
  ],
  "garam-masala": [
    { role: "culinary", form: "blend", label: "葛拉姆马萨拉粉", filename: "Garammasalaphoto.jpg" },
    { role: "culinary", form: "whole", label: "马萨拉整粒配料", filename: "Garam_Masala_1.jpg" },
  ],
  "curry-powder": [
    { role: "culinary", form: "blend", label: "咖喱粉", filename: "Nahrungsmittel_2012-07-08-9517.jpg" },
  ],
  "ras-el-hanout": [
    { role: "culinary", form: "blend", label: "摩洛哥拉斯哈努特粉", filename: "Ras.el.hanout.jpg" },
  ],
  baharat: [
    { role: "culinary", form: "blend", label: "巴哈拉特复合香料", existingLocal: "/food/images/wiki/baharat.png" },
  ],
  zaatar: [
    { role: "culinary", form: "blend", label: "扎塔尔复合香料", filename: "Closeup_image_of_za'atar,_a_blend_of_origanum_syriacum_(hyssop,_sumac,_sesame_seeds_and_salt.jpg" },
  ],
  dukkah: [
    { role: "culinary", form: "blend", label: "埃及杜卡坚果香料", filename: "Du'ah_(dukkah)_-_Egyptian_spice_mix.JPG" },
  ],
  "herbes-provence": [
    { role: "culinary", form: "dried", label: "普罗旺斯干香草碎", filename: "Herbes_de_Provence_02.jpg" },
  ],
  shichimi: [
    { role: "culinary", form: "blend", label: "七味唐辛子", existingLocal: "/food/images/wiki/shichimi.jpg" },
  ],
  berbere: [
    { role: "culinary", form: "blend", label: "埃塞俄比亚柏柏尔香料粉", filename: "Berberespice.jpg" },
  ],
  "soy-sauce": [
    { role: "culinary", form: "liquid", label: "酱油（小碟液态）", filename: "Bowl_of_soy_sauce.jpg" },
  ],
  miso: [
    { role: "culinary", form: "paste", label: "味噌酱体", filename: "Miso_001.jpg" },
    { role: "culinary", form: "other", label: "红味噌", filename: "Miso_003.jpg" },
  ],
  "fish-sauce": [
    { role: "culinary", form: "liquid", label: "鱼露（小碗液态）", filename: "Sauce_de_poisson.jpg" },
  ],
  "shrimp-paste": [
    { role: "culinary", form: "paste", label: "虾酱砖（发酵膏体）", filename: "A_square_of_shrimp_paste_from_Hung_Kee_store.jpg" },
  ],
  gochujang: [
    { role: "culinary", form: "paste", label: "韩式辣椒酱", filename: "Gochujang_by_ayustety_in_Seoul.jpg" },
  ],
  doenjang: [
    { role: "culinary", form: "paste", label: "韩式大酱", filename: "Doenjangwithbeans.jpg" },
  ],
  doubanjiang: [
    { role: "culinary", form: "paste", label: "郫县豆瓣酱", filename: "Doubanjiang.jpg" },
  ],
  douchi: [
    { role: "culinary", form: "whole", label: "豆豉（发酵黑豆）", filename: "2015_1012_Preserved_black_beans_douchi_close-up.jpg" },
  ],
  vinegar: [
    { role: "culinary", form: "liquid", label: "中式香醋 / 糙米醋", filename: "Chinese_Vinegar.jpg" },
    { role: "culinary", form: "other", label: "雪莉酒醋（瓶与碗）", filename: "Sherryvinegar.jpg" },
  ],
  balsamic: [
    { role: "culinary", form: "liquid", label: "巴萨米克黑醋", filename: "Balsamic_vinegar_(drops).jpg" },
  ],
  worcestershire: [
    { role: "culinary", form: "liquid", label: "伍斯特酱", filename: "Worcester_Sauce_001.jpg" },
  ],
  "yellow-mustard": [
    { role: "culinary", form: "paste", label: "美式黄芥末酱", filename: "Mustard.JPG" },
    { role: "culinary", form: "other", label: "第戎芥末酱", filename: "Dijon_mustard_on_a_spoon_-_20051218.jpg" },
  ],
  mayonnaise: [
    { role: "culinary", form: "paste", label: "美乃滋（蛋黄酱）", filename: "Mayonnaise_(1).jpg" },
  ],
  ketchup: [
    { role: "culinary", form: "paste", label: "番茄酱", filename: "Ketchup_20160918_181342_(cropped).jpg" },
  ],
  harissa: [
    { role: "culinary", form: "paste", label: "哈里萨辣椒酱", filename: "Harissa_053_-_stonesoup.jpg" },
  ],
  sambal: [
    { role: "culinary", form: "paste", label: "石臼研磨叁巴酱", filename: "Sambal_cobek.JPG" },
  ],
  sriracha: [
    { role: "culinary", form: "liquid", label: "是拉差辣椒酱", filename: "Siracha_sauce.jpg" },
  ],
  tahini: [
    { role: "culinary", form: "paste", label: "中东白芝麻酱", filename: "Tahina.JPG" },
  ],
  pesto: [
    { role: "culinary", form: "paste", label: "罗勒青酱", filename: "BasilPesto.JPG" },
  ],
  salt: [
    { role: "culinary", form: "other", label: "精制食盐", filename: "Table_salt_with_salt_shaker_V1.jpg" },
    { role: "culinary", form: "whole", label: "盐晶特写", filename: "Salt_-_close-up.jpg" },
  ],
  sugar: [
    { role: "culinary", form: "other", label: "白砂糖与蔗糖对比", filename: "Sucre_blanc_cassonade_complet_rapadura.jpg" },
  ],
  honey: [
    { role: "culinary", form: "liquid", label: "液态蜂蜜", filename: "Runny_hunny.jpg" },
    { role: "culinary", form: "other", label: "结晶蜂蜜", filename: "Crystallized_honey_with_close-up.jpg" },
  ],
  "olive-oil": [
    { role: "culinary", form: "liquid", label: "橄榄油", filename: "Oliven_V1.jpg" },
  ],
  "sesame-oil": [
    { role: "culinary", form: "liquid", label: "芝麻油", existingLocal: "/food/images/wiki/sesame-oil.png" },
  ],
};

// Verify every spice in spices.json is present
const missingIds = spices.map(s => s.id).filter(id => !specs[id]);
if (missingIds.length) {
  throw new Error("Missing manifest specs for: " + missingIds.join(", "));
}

await mkdir(path.join(root, "scripts/data"), { recursive: true });
await writeFile(path.join(root, "scripts/data/spice-image-manifest.json"), JSON.stringify(specs, null, 2));
const totalImages = Object.values(specs).reduce((n, list) => n + list.length, 0);
const culinaryCount = Object.values(specs).filter(list => list.some(x => x.role === "culinary")).length;
console.log(`Generated spice-image-manifest.json: ${Object.keys(specs).length} spices, ${totalImages} images, ${culinaryCount} with culinary hero`);
