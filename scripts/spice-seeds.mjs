// English article titles are explicit editorial choices. Wikidata sitelinks verify identity.
const groups = [
["植物香料", true, `
cumin|孜然|Cumin
black-pepper|黑胡椒|Black pepper
white-pepper|白胡椒|White pepper
cinnamon|肉桂|Cinnamon
cassia|中国肉桂|Cinnamomum cassia
clove|丁香|Clove
nutmeg|肉豆蔻|Nutmeg
mace|肉豆蔻衣|Mace (spice)
star-anise|八角|Star anise
anise|茴芹|Anise
fennel|小茴香|Fennel
coriander|芫荽|Coriander
caraway|葛缕子|Caraway
cardamom|小豆蔻|Cardamom
black-cardamom|黑豆蔻|Black cardamom
turmeric|姜黄|Turmeric
ginger|姜|Ginger
galangal|高良姜类|Galangal
saffron|藏红花|Saffron
sumac|漆树香料|Sumac
allspice|多香果|Allspice
juniper|杜松子|Juniper berry
fenugreek|葫芦巴|Fenugreek
nigella|黑种草|Nigella sativa
poppy-seed|罂粟籽|Poppy seed
sesame|芝麻|Sesame
vanilla|香草荚|Vanilla
tonka|零陵香豆|Dipteryx odorata
grains-paradise|天堂椒|Aframomum melegueta
long-pepper|荜茇|Long pepper
sichuan-pepper|花椒|Sichuan pepper
cubeb|爪哇胡椒|Cubeb
annatto|胭脂树籽|Annatto
asafoetida|阿魏|Asafoetida
liquorice|甘草|Liquorice
`],
["新鲜香草", true, `
thyme|百里香|Thyme
oregano|牛至|Oregano
basil|罗勒|Basil
rosemary|迷迭香|Rosemary
sage|鼠尾草|Salvia officinalis
parsley|欧芹|Parsley
dill|莳萝|Dill
tarragon|龙蒿|Tarragon
chervil|细叶芹|Chervil
marjoram|墨角兰|Marjoram
mint|薄荷属|Mentha
peppermint|胡椒薄荷|Peppermint
spearmint|留兰香|Spearmint
bay-leaf|月桂叶|Bay leaf
lemongrass|柠檬草属|Cymbopogon
makrut-lime|箭叶橙|Citrus hystrix
curry-leaf|咖喱叶|Curry tree
shiso|紫苏|Perilla frutescens
lovage|独活草|Lovage
savory|香薄荷属|Satureja
lemon-balm|香蜂草|Melissa officinalis
chives|细香葱|Chives
garlic-chives|韭菜|Allium tuberosum
`],
["辣椒", false, `
paprika|红椒粉|Paprika
cayenne|卡宴辣椒|Cayenne pepper
jalapeno|墨西哥辣椒|Jalapeño
habanero|哈瓦那辣椒|Habanero
poblano|波布拉诺辣椒|Poblano
chipotle|烟熏辣椒|Chipotle
aleppo-pepper|阿勒颇辣椒|Aleppo pepper
chili-powder|辣椒粉|Chili powder
`],
["复合香料", false, `
five-spice|五香粉|Five-spice powder
garam-masala|葛拉姆马萨拉|Garam masala
curry-powder|咖喱粉|Curry powder
ras-el-hanout|拉斯哈努特|Ras el hanout
baharat|巴哈拉特|Baharat
zaatar|扎塔尔香料|Za'atar
dukkah|杜卡香料|Dukkah
herbes-provence|普罗旺斯香草|Herbes de Provence
shichimi|七味唐辛子|Shichimi
berbere|柏柏尔香料|Berbere
`],
["发酵调味品", false, `
soy-sauce|酱油|Soy sauce
miso|味噌|Miso
fish-sauce|鱼露|Fish sauce
shrimp-paste|虾酱|Shrimp paste
gochujang|韩式辣椒酱|Gochujang
doenjang|韩式大酱|Doenjang
doubanjiang|豆瓣酱|Doubanjiang
douchi|豆豉|Douchi
vinegar|醋|Vinegar
balsamic|巴萨米克醋|Balsamic vinegar
worcestershire|伍斯特酱|Worcestershire sauce
`],
["酱料", false, `
yellow-mustard|黄芥末酱|Mustard (condiment)
mayonnaise|美乃滋|Mayonnaise
ketchup|番茄酱|Ketchup
harissa|哈里萨辣椒酱|Harissa
sambal|叁巴酱|Sambal
sriracha|是拉差辣椒酱|Sriracha
tahini|芝麻酱（Tahini）|Tahini
pesto|青酱|Pesto
`],
["其他调味料", false, `
salt|食盐|Salt
sugar|糖|Sugar
honey|蜂蜜|Honey
olive-oil|橄榄油|Olive oil
sesame-oil|芝麻油|Sesame oil
`],
];
export const seeds = groups.flatMap(([category, botanical, lines]) =>
 lines.trim().split("\n").map(line => {
  const [id, name, enTitle] = line.split("|");
  return { id, name, nameEn: enTitle, category, botanical };
 }));
