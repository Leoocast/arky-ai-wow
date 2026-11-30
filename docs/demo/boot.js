// Generado por dev/web-shots/make-demo.cjs (cabecera de make-boot.cjs)
(() => {
  const P = new URLSearchParams(location.hash.slice(1));
  window.__LANG = P.get('lang') || 'en';
  window.__PANEL = P.get('panel') ?? 'huellas';
  window.__MASCOT = P.get('mascot') || 'boton';
  window.__SKIN = P.get('skin') || 'moderno';
  window.__GAMETEX = true;
  const CTX = { es: {"available":true,"file":"ArkyAI.lua","updatedAt":1796071991176,"addonVersion":"0.2.18","locale":"esES","charKey":"Grimbol-Demo","latest":true,"character":{"name":"Grimbol","surname":"","realm":"","className":"Pícaro","classFile":"ROGUE","race":"No-muerto","faction":"Horda","level":12,"continent":"Reinos del Este","zone":"Claros de Tirisfal","subzone":"Bosque Susurrante","x":20.9,"y":60.6,"resting":false,"instance":"","classIcon":"classicon_rogue","portrait":"achievement_character_undead_male","portraitArt":null,"xp":2523,"xpMax":10100,"rested":0},"details":{"quests":[{"id":95314,"title":"Aquel elixir verde de Vallesombra","level":10,"zone":"Claros de Tirisfal","group":0,"complete":true,"failed":false,"objectives":[{"text":"8/8 Botella de elixir susurrante","done":true}],"turnIn":{"kind":"npc","name":"Carolai Anise","sub":"Oficial alquimista","zone":"Claros de Tirisfal","x":59.4,"y":52.2,"mapID":1420,"way":"/way #1420 59.4 52.2 Carolai Anise"}},{"id":445,"title":"Entrega a Bosque de Argénteos","level":10,"zone":"Claros de Tirisfal","group":0,"complete":true,"failed":false,"objectives":[{"text":"Llévale los hallazgos del boticario Johaan al boticario Renferrel en Bosque de Argénteos.","done":true}],"turnIn":{"kind":"npc","name":"Boticario Renferrel","sub":"Sociedad Real de Boticarios","zone":"Bosque de Argénteos","x":42.8,"y":40.9,"mapID":1421,"way":"/way #1421 42.8 40.9 Boticario Renferrel"}},{"id":99153,"title":"Aquel que partió","level":12,"zone":"Claros de Tirisfal","group":0,"complete":true,"failed":false,"objectives":[{"text":"1/1 Fragmento de cristal resplandeciente","done":true}],"turnIn":{"kind":"npc","name":"Ephram Bárbaro","sub":"Maestro de establos","zone":"Claros de Tirisfal","x":20.2,"y":46.5,"mapID":1420,"way":"/way #1420 20.2 46.5 Ephram Bárbaro"}},{"id":99152,"title":"Sea abajo como arriba","level":12,"zone":"Claros de Tirisfal","group":0,"complete":true,"failed":false,"objectives":[{"text":"6/6 Hueso con resplandor tenue","done":true}],"turnIn":{"kind":"npc","name":"Hilda, la Ultrajadora","sub":"Instructora de paladines","zone":"Claros de Tirisfal","x":22,"y":47.3,"mapID":1420,"way":"/way #1420 22 47.3 Hilda, la Ultrajadora"}},{"id":97960,"title":"Campamento básico: desuello","level":6,"zone":"Campamento","group":0,"complete":false,"failed":false,"objectives":[{"text":"Aumenta tu habilidad de desuello a nivel 20","done":false}],"turnIn":{"kind":"npc","name":"Rand Rhobart","sub":"Desollador","zone":"Claros de Tirisfal","x":65.6,"y":60,"mapID":1420,"way":"/way #1420 65.6 60 Rand Rhobart"}},{"id":97959,"title":"Campamento básico: minería","level":6,"zone":"Campamento","group":0,"complete":false,"failed":false,"objectives":[{"text":"Aumenta tu habilidad de minería a nivel 20","done":false}],"turnIn":{"kind":"npc","name":"Brom Killian","sub":"Instructor de minería","zone":"Entrañas","x":56,"y":37.5,"mapID":1458,"way":"/way #1458 56 37.5 Brom Killian"}},{"id":1885,"title":"Mennet Carkad","level":10,"zone":"Pícaro","group":0,"complete":true,"failed":false,"objectives":[],"turnIn":{"kind":"npc","name":"Mennet Carkad","sub":"","zone":"Entrañas","x":83.5,"y":69.1,"mapID":1458,"way":"/way #1458 83.5 69.1 Mennet Carkad"}}],"items":[{"id":6948,"name":"Piedra de hogar","count":1,"quality":1,"type":"Miscelánea","subType":"Chatarra","classId":15,"bound":true},{"id":1251,"name":"Venda de lino","count":18,"quality":1,"type":"Consumible","subType":"Vendas","classId":0,"ah":14,"ahDays":0,"vendor":10},{"id":7005,"name":"Cuchillo para desollar","count":1,"quality":1,"type":"Arma","subType":"Miscelánea","classId":2,"equipLoc":"INVTYPE_WEAPON","subclassId":14,"ilvl":4,"stats":{"DAMAGE_PER_SECOND":1.3},"ah":149,"ahDays":0,"vendor":2,"auctionGain":139},{"id":6256,"name":"Caña de pescar","count":1,"quality":1,"type":"Arma","subType":"Caña de pescar","classId":2,"equipLoc":"INVTYPE_2HWEAPON","subclassId":20,"ilvl":1,"stats":{"DAMAGE_PER_SECOND":1},"ah":27,"ahDays":0,"vendor":4},{"id":3442,"name":"Fajín de aprendiz","count":1,"quality":1,"type":"Armadura","subType":"Tela","classId":4,"equipLoc":"INVTYPE_WAIST","subclassId":1,"ilvl":12,"stats":{"RESISTANCE0_NAME":12},"vendor":44,"bound":true},{"id":2589,"name":"Paño de lino","count":27,"quality":1,"type":"Objeto comerciable","subType":"Tela","classId":7,"ah":39,"ahDays":0,"vendor":13,"auctionGain":648},{"id":286259,"name":"Hueso con resplandor tenue","count":6,"quality":1,"type":"Misión","subType":"Misión","classId":12,"bound":true},{"id":3238,"name":"Hallazgos de Johaan","count":1,"quality":1,"type":"Misión","subType":"Misión","classId":12,"bound":true},{"id":2515,"name":"Flecha afilada","count":124,"quality":1,"type":"Proyectil","subType":"Flecha","classId":6,"equipLoc":"INVTYPE_AMMO","subclassId":2,"ilvl":15,"reqLevel":10,"stats":{"DAMAGE_PER_SECOND":1.2},"ah":3,"ahDays":0,"auctionGain":248},{"id":8180,"name":"Arco de caza","count":1,"quality":2,"type":"Arma","subType":"Arcos","classId":2,"equipLoc":"INVTYPE_RANGED","subclassId":2,"ilvl":11,"reqLevel":6,"stats":{"DAMAGE_PER_SECOND":4.6,"ATTACK_POWER_VS_BEAST":3},"ah":2500,"ahDays":0,"vendor":240,"auctionGain":2135},{"id":268801,"name":"Botella de elixir susurrante","count":8,"quality":1,"type":"Misión","subType":"Misión","classId":12,"bound":true},{"id":9754,"name":"Capa de nómada","count":1,"quality":1,"type":"Armadura","subType":"Tela","classId":4,"equipLoc":"INVTYPE_CLOAK","subclassId":1,"ilvl":11,"reqLevel":6,"stats":{"RESISTANCE0_NAME":10},"ah":200,"ahDays":0,"vendor":70,"auctionGain":120},{"id":1505,"name":"Capa combada","count":1,"quality":0,"type":"Armadura","subType":"Tela","classId":4,"equipLoc":"INVTYPE_CLOAK","subclassId":1,"ilvl":12,"reqLevel":7,"stats":{"RESISTANCE0_NAME":10},"ah":69,"ahDays":0,"vendor":48},{"id":159,"name":"Agua de manantial refrescante","count":1,"quality":1,"type":"Consumible","subType":"Comida y bebida","classId":0,"ah":5,"ahDays":0,"vendor":1},{"id":286269,"name":"Fragmento de cristal resplandeciente","count":1,"quality":1,"type":"Misión","subType":"Misión","classId":12,"bound":true},{"id":118,"name":"Poción de sanación menor","count":1,"quality":1,"type":"Consumible","subType":"Pociones","classId":0,"ah":13,"ahDays":0,"vendor":5}],"equipment":[{"id":6508,"slot":"Espalda","name":"Capa de infantería","quality":1,"slotKey":"BackSlot","equipLoc":"INVTYPE_CLOAK","classId":4,"subclassId":1,"ilvl":9,"reqLevel":4,"stats":{"RESISTANCE0_NAME":8},"ah":100,"ahDays":0,"vendor":34},{"id":281284,"slot":"Pecho","name":"Jubón de aúllacueros","quality":2,"slotKey":"ChestSlot","equipLoc":"INVTYPE_CHEST","classId":4,"subclassId":2,"ilvl":11,"stats":{"AGILITY":2,"RESISTANCE0_NAME":58},"vendor":155},{"id":2105,"slot":"Camisa","name":"Camisa de matón","quality":1,"slotKey":"ShirtSlot","equipLoc":"INVTYPE_BODY","classId":4,"subclassId":0,"ilvl":1,"ah":8799,"ahDays":0,"vendor":1},{"id":1504,"slot":"Muñeca","name":"Brazales de cuero combados","quality":0,"slotKey":"WristSlot","equipLoc":"INVTYPE_WRIST","classId":4,"subclassId":2,"ilvl":11,"reqLevel":6,"stats":{"RESISTANCE0_NAME":23},"ah":89,"ahDays":0,"vendor":32},{"id":5939,"slot":"Manos","name":"Guantes de costura","quality":1,"slotKey":"HandsSlot","equipLoc":"INVTYPE_HAND","classId":4,"subclassId":2,"ilvl":8,"stats":{"RESISTANCE0_NAME":28},"vendor":20},{"id":2173,"slot":"Cintura","name":"Cinturón de cuero viejo","quality":1,"slotKey":"WaistSlot","equipLoc":"INVTYPE_WAIST","classId":4,"subclassId":2,"ilvl":5,"stats":{"RESISTANCE0_NAME":19},"vendor":6},{"id":3272,"slot":"Piernas","name":"Leotardos de piel de zombi","quality":1,"slotKey":"LegsSlot","equipLoc":"INVTYPE_LEGS","classId":4,"subclassId":2,"ilvl":5,"stats":{"RESISTANCE0_NAME":29},"vendor":13},{"id":2963,"slot":"Pies","name":"Botas de cuero quemado","quality":1,"slotKey":"FeetSlot","equipLoc":"INVTYPE_FEET","classId":4,"subclassId":2,"ilvl":9,"reqLevel":4,"stats":{"RESISTANCE0_NAME":34},"ah":500,"ahDays":1,"vendor":41},{"id":2494,"slot":"Mano derecha","name":"Estilete","quality":1,"slotKey":"MainHandSlot","equipLoc":"INVTYPE_WEAPON","classId":2,"subclassId":15,"ilvl":8,"reqLevel":3,"stats":{"DAMAGE_PER_SECOND":3.3},"ah":1299,"ahDays":0,"vendor":80},{"id":2138,"slot":"Mano izquierda","name":"Abrecartas afilado","quality":0,"slotKey":"SecondaryHandSlot","equipLoc":"INVTYPE_WEAPON","classId":2,"subclassId":15,"ilvl":7,"reqLevel":2,"stats":{"DAMAGE_PER_SECOND":2.1},"ah":85,"ahDays":0,"vendor":38},{"id":2947,"slot":"A distancia","name":"Cuchillo arrojadizo pequeño","quality":1,"slotKey":"RangedSlot","equipLoc":"INVTYPE_THROWN","classId":2,"subclassId":16,"ilvl":3,"stats":{"DAMAGE_PER_SECOND":1},"ah":500,"ahDays":0,"vendor":8}]},"stats":{"primary":[28,37,29,20,29],"primaryNames":["Fuerza","Agilidad","Aguante","Intelecto","Espíritu"],"armor":273,"attackPower":69,"rangedAttackPower":66,"spellPower":0,"healing":0,"crit":8.57,"spellCrit":0,"dodge":17.09,"health":252,"mana":0,"labels":{"ATTACK_POWER_VS_BEAST":"Poder de ataque contra bestias","DAMAGE_PER_SECOND":"daño por segundo","AGILITY":"Agilidad","RESISTANCE0_NAME":"Armadura"}},"professions":[{"name":"Minería","rank":8,"max":75,"icon":"trade_mining"},{"name":"Desuello","rank":1,"max":75,"icon":"inv_misc_pelt_wolf_01"},{"name":"Primeros auxilios","rank":54,"max":75,"icon":"spell_holy_sealofsacrifice"},{"name":"Cocina","rank":1,"max":75,"icon":"inv_misc_food_15"}],"counts":{"quests":7,"questsReady":5,"skills":4,"equipment":11,"bagItems":16,"equipmentLow":9,"bagFree":47,"bagSlots":64},"collapsedHeaders":[],"questieDB":true,"auction":{"addon":"Auctionator","realm":"PvP Horde","count":26401,"newestAt":1796022000000},"market":{"total":399,"lastAt":1796022000000,"scanAt":1796068237000},"huellas":{"since":1796009343,"days":[{"date":"2026-11-29","sessions":[[73743,73902],[74509,86398]],"played":11831,"m":{"pie":30820,"montura":0,"vuelo":0,"nado":99,"fantasma":1947},"total":32866,"jumps":1717,"falls":0,"still":931,"afk":0,"levels":[1,9],"xp":26584,"quests":34,"mobs":223,"deaths":4,"goldIn":9932,"goldOut":1749,"items":497,"fish":0,"route":[{"t":73748,"place":"Sepulcro Sombrío","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":74688,"place":"Camposanto","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":76967,"place":"Hoya Nocturácnidas","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":77238,"place":"Camposanto","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":78195,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":78253,"place":"Hacienda Solliden","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":78507,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":78864,"place":"Charca Aguaserena","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":78916,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":78974,"place":"Mansión Fríogar","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":79024,"place":"Charca Aguaserena","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":79043,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":79053,"place":"Mansión Fríogar","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":79102,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":79133,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":79476,"place":"Mesón La Horca","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":79582,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":79726,"place":"Mesón La Horca","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":79882,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":79896,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":80046,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":80112,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":80331,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":80616,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":80957,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":81003,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":82026,"place":"Camposanto","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":82090,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":82099,"place":"Hacienda Solliden","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":82497,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":82583,"place":"Hacienda Solliden","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":82676,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":82738,"place":"Charca Aguaserena","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":82813,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":82833,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":83030,"place":"Mesón La Horca","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":83076,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":83146,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":83225,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":83424,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":83708,"place":"Granja de Garren","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":83770,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84070,"place":"Granja de Garren","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84323,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84343,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84365,"place":"Granja de Garren","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84424,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84441,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84464,"place":"Granja de Garren","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84617,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84635,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84658,"place":"Granja de Garren","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":84719,"place":"La Costa Norte","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":85322,"place":"Granja de Garren","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":85366,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":85398,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":85460,"place":"Concejo de Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":85508,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":85608,"place":"Mesón La Horca","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":85681,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":85691,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":85766,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":85861,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":85936,"place":"Molinos de Agamand","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":86391,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false}],"firsts":["Sepulcro Sombrío","Camposanto","Hoya Nocturácnidas","Claros de Tirisfal","Hacienda Solliden","Charca Aguaserena","Mansión Fríogar","Rémol","Mesón La Horca","Granja de Garren","La Costa Norte","Concejo de Rémol","Molinos de Agamand"],"flights":[],"dungeons":[],"slept":null,"trail":["sBsWAcz","sBsVAcz","sBsVAczBsVAc3BsYAc6BsVAc2BsYAc6BseAcoBsmAcgBspAcHBsmAcMBsgAcNBsmAcMBspAb+BstAb8BspAb8BsqAcBBsuAb3BsxAb7BstAb4BstAb8BsoAb9BssAb7BsqAb/BssAb6BspAb3BspAcEBsiAcNBssAcOBssAcJBsqAcOBssAcSBs0AcXBs5AcSBs+AcSBs6AcSBs1AcbBs5AceBtCAcZBtBAcVBtKAcWBtMAcIBtLAcEBtGAcIBtPAcLBs7AcRBs7AcLBtCAcBBtGAcEBs/Ab8Bs1Ab+BtJAbcBtOAbZBs6AbgBs2AbgBs3AbkBszAblBs3AbuBs7AbwBs/AbvBs2Ab/Bs0Ab6BsfAcDBsYAcHBscAcKBshAcIBsmAcLBsiAcNBsrAcMBsnAcKBsqAcNBs6AcMBs9AcFBtCAcCBtAAb9Bs9Ab7Bs3Ab7Bs0Ab4Bs2Ab8BsxAb8BsuAcABsrAb+BsnAcJBsiAcNBstAcOBsfAcNBspAcNBstAcJBsqAcEBsrAb+Bs1Ab/BszAcHBsvAcLBspAcKBsgAcBBsbAb2BsbAbwBsgAbnBscAbNBsZAbJBsVAbLBsUAbPBsQAbSBsMAbQBsFAbbBsIAbfBrvAbhBrrAbgBrwAbhBruAbnBrwAbjBrrAbhBsIAbgBsWAb0BsgAcDBsrAcMBsgAcOBsqAcPBstAcLBtMAcWBtUAchBtaAcjBtcAcfBtZAcjBtVAciBtXAcdBtUAcf","fBsgAcEBs3AcEBtIAcOBtPAcY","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","sBw5AYpBw4AYhBwzAYiBw2AYl","fBwgAabBwnAaQBw1AaKBw3AZyBw8AZWBw1AYqBwxAYj","sBwxAYjBwuAYdBwyAYdBw1AYgBw2AYcBwuAYTBwyAYWBwzAYcBw3AYf","fBwfAacBwkAaZBwoAaOBw3AaJBwzAZWBwzAY+Bw1AYlBwyAYe","sBwyAYeBw1AYZBxGAYVBxJAYTBxHAYPBxDAYWBxAAYTBxAAYOBw9AYKBxBAYPBw/AYTBw7AYQBxEAYJBxFAYFBxJAYNBxOAYPBxKAYNBxOAYJBxMAYNBxYAYCBxRAYIBxOAYRBxHAYHBxQAYNBxPAYTBxLAYWBxNAYSBxLAYNBxJAYSBxTAYVBxRAYRBxLAYPBxOAYUBxUAYTBxLAYjBxHAYmBxHAYyBxQAZCBxNAZHBxQAZaBxPAZmBxGAZ2BxDAaCBw6AaQBw8AaWBxEAafBxHAarBxCAauBxMAauBxPAapBxNAalBxSAalBxOAalBxPAaqBxKAatBxEAatBxAAawBxFAatBxIAayBxNAayBxNAauBxSAazBxWAazBxZAavBxWAa0BxfAa7BxxAbUBx8AbjBxeAa8BxPAayBxOAajBxSAalBxNAalBxPAapBxMAauBwiAajBwdAaZBwYAaWBwNAakBv7AaoBvfAaeBvYAadBvPAaWBu/AZpBu6AZgBu8AZSBu+AZWBu6AZYBvAAZXBvFAZbBvHAZmBvIAZgBvMAZmBvUAZsBvYAZqBvXAZvBvbAZzBvfAZzBvaAZ2BvbAZ7BvRAZ5BvbAZ9BvYAZ4BvcAZtBvmAZ0BvbAZ2BvYAZzBvaAZuBvfAZwBvbAZzBvKAZvBu6AZwBu7AZ0Bu3AZwBuzAZv"],"trailTimes":"","deathsAt":[{"t":77558,"x":699.5,"y":182.4},{"t":84321,"x":722.5,"y":156.5},{"t":84422,"x":722.2,"y":157.3},{"t":84614,"x":722.1,"y":156.4}],"kills":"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","killNames":["Murciumbrío","Zombi descerebrado","Zombi espantoso","Carroñero joven","Murciumbrío sarnoso","Carroñero pulgoso","Esqueleto armadóseo","Nocturácnida joven","Araña nocturácnida","Conversa Escarlata","Iniciado Escarlata","Meven Korgal","Converso Escarlata","Iniciada Escarlata","Samuel Fipps","Mozo de labranza de Tirisfal","Guerrero Escarlata","Can oscuro decrépito","Can oscuro maldito","Zelote Escarlata capturado","Murciumbrío superior","Cuerpo devastado","Muerto en podredumbre","Granjero de Tirisfal","Guerrera Escarlata","Gnoll Putrepellejo","Asaltatumbas Putrepellejo","Bastardo Putrepellejo","Oráculo menor Anca Vil","Saltacharco Anca Vil","Tirahuesos Ojosombra","Soldado armadóseo","Devlin Agamand"],"pvp":[]},{"date":"2026-11-30","sessions":[[0,6159],[6628,6656],[39722,39792],[44027,46152],[48220,49990]],"played":10122,"m":{"pie":20125,"montura":0,"vuelo":0,"nado":0,"fantasma":3473},"total":23598,"jumps":697,"falls":0,"still":2615,"afk":0,"levels":[9,12],"xp":19939,"quests":18,"mobs":107,"deaths":8,"goldIn":14868,"goldOut":4201,"items":162,"fish":0,"route":[{"t":0,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":41,"place":"Molinos de Agamand","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":426,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":437,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":489,"place":"Molinos de Agamand","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":936,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":942,"place":"Granja de Garren","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":1560,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":1596,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":1672,"place":"Mesón La Horca","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":1808,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":1872,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":2878,"place":"Ruinas de Lordaeron","zone":"Entrañas","via":"","died":false,"first":true},{"t":2926,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":3453,"place":"Ruinas de Lordaeron","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":3544,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":3792,"place":"Ruinas de Lordaeron","zone":"Entrañas","via":"","died":false,"first":false},{"t":3842,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":4033,"place":"Hacienda Balnir","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":4270,"place":"El Baluarte","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":4275,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":4297,"place":"Hacienda Balnir","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":4619,"place":"Avanzada de los Cruzados","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":5014,"place":"El Baluarte","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5033,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5044,"place":"Hacienda Balnir","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5073,"place":"Avanzada de los Cruzados","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5198,"place":"Vega Venerácnidas","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":5411,"place":"Avanzada de los Cruzados","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5446,"place":"Hacienda Balnir","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5506,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5648,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5742,"place":"Mesón La Horca","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5797,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5847,"place":"Mesón La Horca","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5903,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":5997,"place":"Mesón La Horca","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":44052,"place":"Rémol","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":44077,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":44155,"place":"Charca Aguaserena","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":44206,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":44402,"place":"Hacienda Solliden","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":44492,"place":"Claros de Tirisfal","zone":"Claros de Tirisfal","via":"","died":false,"first":false},{"t":45066,"place":"Fuerte de Bandarion","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":45587,"place":"Bosque Susurrante","zone":"Claros de Tirisfal","via":"","died":false,"first":true},{"t":46115,"place":"Vallesombra","zone":"Claros de Tirisfal","via":"","died":false,"first":true,"causes":[{"name":"Merodeador vallesombra","spell":"","amount":15,"env":""}]},{"t":49147,"place":"Bosque Susurrante","zone":"Claros de Tirisfal","via":"","died":false,"first":false}],"firsts":["Ruinas de Lordaeron","Hacienda Balnir","El Baluarte","Avanzada de los Cruzados","Vega Venerácnidas","Fuerte de Bandarion","Bosque Susurrante","Vallesombra"],"flights":[],"dungeons":[],"slept":null,"trail":["sBuvAZuBuyAZqBuuAZlBuxAZbBuwAZgBu5AZnBu/AZnBvAAZbBvCAZZBvHAZaBvDAZeBu3AZJBudAYtBuZAYsBuWAYpBuhAYkBuoAYaBu3AYWBuzAYXBu0AYcBu5AYVBu1AYVBu0AYZBu4AYbBu6AYYBu2AYVBuuAYc","fBwgAacBwiAaXBwLAaRBvvAaPBvjAaRBvVAaYBvRAaYBvLAaPBu2AZNButAYl","sButAYlBuvAYhBuuAYdBvAAYvBvLAYuBvPAY2BvCAY+BuzAY8","sBuzAY8BvOAZABvVAZEBvaAZCBveAZDBvYAZCBvZAY9BviAY2BvlAYxBvoAY2BvzAY0BwCAYsBwNAYuBwSAYxBwdAY0BwYAY6BwcAY9BwdAY3BwnAYxBw4AYfBxGAZIBxOAZRBxQAZwBxVAZ7BxRAaMBxVAajBxTAapBxOAatBw3AaqBxKAavBxUAa1BxYAasBxVAa1BxMAauBxOAaqBxNAalBxSAalBxNAalBxPAawBxTAa1BxGAbCBwgAbYBwbAbjBwcAbeBwYAbgBwbAbuBwdAbqBwiAbs","fBxbAcaBxXAcEBxAAb8BwnAbv","sBwnAbvBweAbzBwPAcGBwFAcNBwCAcWBwGAcXBwKAchBv5AcfBvzAcYBvsAcYBvyAcaBv1AcjBvwAchBvvAcmBvyAcbBv4AcZBwDAcaBwAAcVBwJAcJBwHAcFBv2AcSBv4AcOBv7AcSBv2AcVBv3AcPBv3AcZBvzAcYBv2AcWBv0AcZBv9AcOBv+AcTBwLAb/BwNAb1BwYAboBwhAbeBwzAbIBxNAa4BxMAatBxWAa7BxoAbdBxsAbhBx5AbkBx7AboByGAbrByZAbrByaAb0ByeAb4","fBxcAcaBxeAcXBxXAcLBxZAcEByFAcCByXAcIByfAcHByiAb/","sByiAb/BykAb7ByhAb/ByfAbnBydAbiBybAbyBymAb7ByqAb5BypAb+BywAcGBypAcABytAcCByrAb+BysAcCByoAb/ByqAcDBymAcNByiAcLByhAcHByiAcMBydAcLBycAcPByWAcOByWAcSByRAcTByUAcLByfAcHByjAcJBycAcIByZAcF","fBxcAcbBxhAcRBxZAcPBxZAcJBxdAcEBx9AcBByMAcF","sByMAcFByYAcI","fBxdAcaBxZAcLBxaAcFByCAcJByXAcJ","sByXAcJByYAcDBySAcLByPAcIByVAcLBybAcKBykAcCByqAcDBzBAb5BzJAbwBzaAbvBzdAbyBziAbwBzrAb0BzjAbxBzpAbyBzwAbqBzeAbrBzdAbw","fB0kAcjB0gAclB0IAcPBz/AcBBzwAb7BzjAby","sBzjAbyBzcAbpBzYAbqBzWAbzBzdAbkBziAbhBzhAbcBzdAblBzlAbuBzuAb1BzsAbxBzsAbnBzoAbbBzwAbNBzvAbIBz8AbCB0GAa9Bz+AbDB0BAbMB0FAbMB0BAbLBz+AbGBzzAbGBzzAbBB0AAbCBz+AbFB0EAbMB0IAbKB0CAbIB0GAbH","fB0kAckB0nAcnB0hAcPB0hAcDB0jAb1B0ZAblB0OAbPB0KAbJB0DAbK","sB0DAbKB0RAbFB0bAa9B0mAa+B0vAbGB00AbGB0zAbCB03Aa+B02AayB08AaoB08AajB01AabB1CAanB1IAaqB1IAawB0xAa5B0oAa3B0OAbJB0JAbNBz3AbSBzwAbYBzoAbcBzkAbjBzAAbvBy4AboBy0AboBynAbkByIAbnBx+AblBx+AbpBx6AbgBxRAa1BxOAavBxJAatBxAAawBxGAatBxRAazBxWAazBxXAauBxWAazBxRAa0BxWAazBxYAarBxZAawBxXAarBxYAavBxYAaqBxWAa0BxaAa0BxaAapBxVAaoBxQAasBxOAaoBxRAayBxVAa0BxYAaqBxWAa0BxLAaxBw1AalBwyAagBw7AaoBxNAauBxVAa0BxZAawBxVAav","sBxWAat","sBxWAat","sBxWAatBxWAaoBxXAayBxSAa0BxOAawBxTAa0BxXAaz","sBxYAavBxWAarBxXAaxBxVAa1BxBAarBwiAavBwLAawBwBAapBv/AakBvwAacBvYAaaBu5AacBunAafBucAabBuLAaWBt6AaOBtuAaRBtqAaVBsuAaS","sBsuAaSBsiAaVBsXAaKBsLAaIBrsAaIBrmAaUBrZAafBrGAadBq/AaSBrCAaCBrIAaBBrCAZ/BrHAaCBrCAZ6Bq/AZ+BrBAZ6BrFAZ9","sBrEAZ9BrJAZ/BrDAaBBq/AaHBrDAaBBrIAaBBrFAZ8BrAAZ8BrFAZ9BrHAaCBrCAaDBrDAaMBqzAaJBq7AaQBrDAalBq+Aa3Bq8Aa9Bq3Aa7Bq7Aa9Bq5AbCBq/AbTBq4AbnBqkAb9BqZAcBBqMAcLBqBAcMBp1AcIBp3AcEBpmAcKBpjAcP","sBpjAcPBpmAcKBphAcKBpdAcO","fBqYAcWBqOAcTBp+AcSBp2AcUBpnAcPBpoAcK","sBpoAcKBpjAcOBpWAcKBpMAcLBpIAcJBpIAcFBpEAcEBpEAb7BpHAb4BpFAbzBpGAb9BpCAbyBpFAb3BpEAcIBo+AcJBpFAcQBpJAciBpMAcPBpjAcKBqGAcHBq3AbsBq5Abn"],"trailTimes":"","deathsAt":[{"t":424,"x":708.6,"y":156.4},{"t":1976,"x":720.1,"y":177.1},{"t":2876,"x":732.7,"y":178.7},{"t":3775,"x":732,"y":179.4},{"t":3867,"x":732.2,"y":179.9},{"t":4268,"x":738.8,"y":177.7},{"t":5012,"x":742.9,"y":173.6},{"t":48578,"x":674.9,"y":180.7,"by":{"name":"Merodeador vallesombra","spell":"","amount":15,"env":""}}],"kills":"BuyAZtAADABBuxAZoAAXABButAZnAAmACBuxAZhAA5ABBuxAZbABNABBvAAZpABsABBvDAZWACEABBvEAZdACZABBuWAYqAD0ADBu0AYWAGXAEButAYeAI/AEBuyAY7AKtAFBuzAY6AK5ABBveAZDAMOABBveAZDANFAGBwfAYxATWAHBw5AYeAXkAIBwCAcMAgKAJBwGAcXAgnAJBwLAcjAg5AKBv4AcgAhZAJBvzAcYAhvAJBvzAcXAiEAJBvxAcYAiZALBv0AccAi7AKBv1AcdAjYAJBv2AckAjqAJBvvAckAj8AJBv5AcZAkVAMBv4AcYAkrAJBv/AcXAlBAKBwIAcKAlWAJBv3AcSAl/AJBv7AcSAmUAJBv1AcNAmyAJBvzAcZAnSAJBv2AcWAnnALBv9AcRAoNAJBydAb3AsGANBynAb6AviAOByoAb9AwNAPBywAcFAw5AOBywAcCAxWAQBytAcCAyEAOByoAb/AzDANByiAcKAzpANByiAcKA0jANBycAcMA1MAOByVAcOA14ANByRAcUA2hANByTAcJA3GANByiAcKA33ARByiAcJA4AAQByiAcKA6NAOByYAcCA6/AOBySAcJA9xARBzKAbwA+7ASBzdAbyA/ZATBznAbyBAGATBzjAbxBAhAUBzrAbvBA4ATBzxAbqBBcATBzsAbpBCCAUBzeAbrBCmAUBzWAbtBEFAUBzVAb0BEZATBzeAbiBFCAUBzjAbfBFcATBzgAbYBF7AUBzdAbiBGWAUBzqAbyBGzATBzwAb1BHSATBzvAboBHvAUBz/AbIBJMAJB0BAbMBJtAVB0EAbNBKEAJBz1AbABLvAVBz9AbBBMJAJBz+AbBBMbAVB0FAbKBNXAVB0EAbJBQhAWB0EAbJBQjAVB0oAa+BRgAXB00AbGBR6AXB0zAa/BSRAXB02AayBSpAXB08AaoBTAAXB05AadBTRAYB1JAatBULAXBxYAaoBb0AZBp3AcILQIAaBpeAcLLyWAbBpdAcQLy+AcBpdAcNL0XAbBpdAcPL5JAbBpYAcML5aAcBpIAcFL6BAABpKAcFL6OAbBpEAcCL6nAbBpEAb7L67AcBpEAb4L7NAcBpFAbyL7kAcBpEAb2L8VAcBo9AcJL9PAcBpAAcQL9nAbBpLAcbL+sAbBqAAcIMAUAd","killNames":["Tirahuesos Ojosombra","Soldado armadóseo","Thurman Agamand","Gregor Agamand","Soldado testapartida","Nissa Agamand","Bastardo Putrepellejo","Ojo de cresa","Zelote Escarlata","Misionera Escarlata","Capitán Perrine","Misionero Escarlata","Neófito oscuro","Déspota oscura","Neófita oscura","Can oscuro decrépito","Déspota oscuro","Murciumbrío vampírico","Horror sangrante","Espíritu deambulante","Fraile Escarlata","Capitán Vachon","Nocturácnida sañosa","Sri'skulk","Montaraz capturado","Esclava mancillada","Merodeador vallesombra","Místico vallesombra","Zelote mancillada"],"pvp":[]}],"knownBefore":10,"discovered":22},"mapFrame":{"world":[1002,668],"continents":[{"cont":0,"mapID":1415,"x0":7466.60009765625,"y0":16000,"x1":-16000,"y1":-19199.900390625,"rect":[0.3714831173419952,1.159155130386353,0.08150118589401245,0.8690999746322632]},{"cont":1,"mapID":1414,"x0":12799.900390625,"y0":17066.599609375,"x1":-11733.2998046875,"y1":-19733.2109375,"rect":[-0.1858932375907898,0.6340912580490112,0.06767673790454865,0.8877435326576233]}],"cities":[{"mapID":1453,"rect":[0.6909628510475159,0.7298431992530823,0.6004596948623657,0.6393364667892456],"art":[1002,668],"tile":[256,256],"files":[8038833,8038837,8038838,8038839,8038840,8038841,8038842,8038843,8038844,8038834,8038835,8038836]},{"mapID":1454,"rect":[0.2764021754264832,0.307655394077301,0.4195281863212585,0.4507961273193359],"art":[1002,668],"tile":[256,256],"files":[8093509,8093513,8093514,8093515,8093516,8093517,8093518,8093519,8093520,8093510,8093511,8093512]},{"mapID":1455,"rect":[0.7454849481582642,0.7631768584251404,0.4854545891284943,0.5031623840332031],"art":[1002,668],"tile":[256,256],"files":[8062942,8062946,8062947,8062948,8062949,8062950,8062951,8062952,8062953,8062943,8062944,8062945]},{"mapID":1456,"rect":[0.182877391576767,0.206134557723999,0.5239494442939758,0.5472089052200317],"art":[1002,668],"tile":[256,256],"files":[8096388,8096392,8096393,8096394,8096395,8096396,8096397,8096398,8096399,8096389,8096390,8096391]},{"mapID":1457,"rect":[0.1289164125919342,0.1524985134601593,0.1533022522926331,0.1768925786018372],"art":[1002,668],"tile":[256,256],"files":[8085593,8085597,8085598,8085599,8085600,8085601,8085602,8085603,8085604,8085594,8085595,8085596]},{"mapID":1458,"rect":[0.7099772691726685,0.7314453125,0.2690705955028534,0.2905541360378265],"art":[1002,668],"tile":[256,256],"files":[8067697,8067701,8067702,8067703,8067704,8067705,8067706,8067707,8067708,8067698,8067699,8067700]}],"zones":{"1411":[0.2381189167499542,0.355936586856842,0.4350898265838623,0.552919328212738],"1412":[0.1391483545303345,0.2762773633003235,0.4866228699684143,0.623742401599884],"1413":[0.1359452903270721,0.3617392778396606,0.4416358768939972,0.6674758791923523],"1416":[0.711988091468811,0.7746440172195435,0.2817554473876953,0.3444055318832398],"1417":[0.7489103674888611,0.8294678926467896,0.3365742266178131,0.4171243607997894],"1418":[0.7760425209999084,0.831705629825592,0.5297686457633972,0.5854265093803406],"1419":[0.7573017477989197,0.8322650194168091,0.686743438243866,0.7616997957229614],"1420":[0.6616395711898804,0.7627561688423157,0.2033029794692993,0.3044101297855377],"1421":[0.6523158550262451,0.746299684047699,0.2761616706848145,0.3701367676258087],"1422":[0.7201930284500122,0.8164145946502686,0.2191053628921509,0.3153179883956909],"1423":[0.7800052165985107,0.8762733936309814,0.2081974744796753,0.3044101297855377],"1424":[0.7056479454040527,0.7772546410560608,0.318674236536026,0.3902743458747864],"1425":[0.7647607922554016,0.8509126901626587,0.282874196767807,0.3690180480480194],"1426":[0.689191460609436,0.79939866065979,0.4622240364551544,0.5724210739135742],"1427":[0.7367427349090576,0.7866716384887695,0.5368307828903198,0.586755096912384],"1428":[0.7354840040206909,0.8010303378105164,0.5680859088897705,0.6336027979850769],"1429":[0.6951586604118347,0.7728258967399597,0.5985718965530396,0.6762551665306091],"1430":[0.7481644153594971,0.8041071891784668,0.6632496118545532,0.7191872596740723],"1431":[0.7108692526817322,0.7712874412536621,0.6582152843475342,0.7186278700828552],"1432":[0.7741312384605408,0.835854709148407,0.4827111661434174,0.5444522500038147],"1433":[0.7671383619308472,0.8157153129577637,0.6198980808258057,0.6684938669204712],"1434":[0.6798210144042969,0.8226149082183838,0.7069509625434875,0.8497315645217896],"1435":[0.7792593240737915,0.8305867314338684,0.6549988985061646,0.706321656703949],"1436":[0.6620125770568848,0.7403324246406555,0.6475871801376343,0.7258997559547424],"1437":[0.7382346391677856,0.8307732343673706,0.4041888117790222,0.4966955780982971],"1438":[0.1093921959400177,0.2228462994098663,0.1000555455684662,0.2134978175163269],"1439":[0.128842830657959,0.2747918367385864,0.2169798165559769,0.362943559885025],"1440":[0.1565099954605103,0.285004585981369,0.3393359184265137,0.4678202271461487],"1441":[0.2040455937385559,0.302087664604187,0.6281297206878662,0.7261816263198853],"1442":[0.1220652535557747,0.2308771908283234,0.3980417549610138,0.5068878531455994],"1443":[0.1000615358352661,0.2002390176057816,0.4804249405860901,0.5806357264518738],"1444":[0.07313704490661621,0.2279990315437317,0.5746468305587769,0.7295243144035339],"1445":[0.2161151617765427,0.3330972492694855,0.5635045766830444,0.6804983615875244],"1446":[0.1992641687393189,0.3530120551586151,0.691919207572937,0.8456825613975525],"1447":[0.2674108445644379,0.3804007172584534,0.316981703042984,0.4300061464309692],"1448":[0.1578098088502884,0.2859330177307129,0.2570920288562775,0.385228157043457],"1449":[0.1825059950351715,0.2649504840373993,0.6949833631515503,0.7774361371994019],"1450":[0.2251673191785812,0.2766023278236389,0.211687296628952,0.2631506323814392],"1451":[0.1378485560417175,0.2154652774333954,0.6947047710418701,0.7723524570465088],"1452":[0.2014459371566773,0.3596502840518951,0.2102944701910019,0.3685147166252136],"1453":[0.6909628510475159,0.7298431992530823,0.6004596948623657,0.6393364667892456],"1454":[0.2764021754264832,0.307655394077301,0.4195281863212585,0.4507961273193359],"1455":[0.7454849481582642,0.7631768584251404,0.4854545891284943,0.5031623840332031],"1456":[0.182877391576767,0.206134557723999,0.5239494442939758,0.5472089052200317],"1457":[0.1289164125919342,0.1524985134601593,0.1533022522926331,0.1768925786018372],"1458":[0.7099772691726685,0.7314453125,0.2690705955028534,0.2905541360378265],"2482":[0.2149546295404434,0.2923392057418823,0.2848084568977356,0.3621775507926941],"2548":[0.7718468904495239,0.880375862121582,0.5491370558738708,0.6576558947563171],"2652":[0.149268239736557,0.1949469447135925,0.5590475797653198,0.6047309041023254]}},"errors":[],"_demo":{"linen":{"id":2589,"name":"Paño de lino","price":39,"prevPrice":22,"chg":0.7727272727272727,"qty":13706,"vendor":13,"low":22,"high":39,"days":4}},"characters":[{"key":"Grimbol-Demo","name":"Grimbol","surname":"","className":"Pícaro","classFile":"ROGUE","race":"No-muerto","level":12,"zone":"Claros de Tirisfal","portrait":"achievement_character_undead_male","portraitArt":null,"classIcon":"classicon_rogue","updatedAt":1796071991176,"last":true}]}, en: {"available":true,"file":"ArkyAI.lua","updatedAt":1796071991176,"addonVersion":"0.2.18","locale":"enUS","charKey":"Grimbol-Demo","latest":true,"character":{"name":"Grimbol","surname":"","realm":"","className":"Rogue","classFile":"ROGUE","race":"Undead","faction":"Horde","level":12,"continent":"Eastern Kingdoms","zone":"Tirisfal Glades","subzone":"Whispering Forest","x":20.9,"y":60.6,"resting":false,"instance":"","classIcon":"classicon_rogue","portrait":"achievement_character_undead_male","portraitArt":null,"xp":2523,"xpMax":10100,"rested":0},"details":{"quests":[{"id":95314,"title":"That Shadowvale Green Elixir","level":10,"zone":"Tirisfal Glades","group":0,"complete":true,"failed":false,"objectives":[{"text":"Bottle of Whispering Elixir: 8/8","done":true}],"turnIn":{"kind":"npc","name":"Carolai Anise","sub":"","zone":"Tirisfal Glades","x":59.4,"y":52.2,"mapID":1420,"way":"/way #1420 59.4 52.2 Carolai Anise"}},{"id":445,"title":"Delivery to Silverpine Forest","level":10,"zone":"Tirisfal Glades","group":0,"complete":true,"failed":false,"objectives":[],"turnIn":{"kind":"npc","name":"Apothecary Renferrel","sub":"","zone":"Silverpine Forest","x":42.8,"y":40.9,"mapID":1421,"way":"/way #1421 42.8 40.9 Apothecary Renferrel"}},{"id":99153,"title":"The One That Got Away","level":12,"zone":"Tirisfal Glades","group":0,"complete":true,"failed":false,"objectives":[{"text":"Glowing Crystal Fragment: 1/1","done":true}],"turnIn":{"kind":"npc","name":"Ephram Barbaro","sub":"","zone":"Tirisfal Glades","x":20.2,"y":46.5,"mapID":1420,"way":"/way #1420 20.2 46.5 Ephram Barbaro"}},{"id":99152,"title":"As Above, So Below","level":12,"zone":"Tirisfal Glades","group":0,"complete":true,"failed":false,"objectives":[{"text":"Faintly Glowing Bone: 6/6","done":true}],"turnIn":{"kind":"npc","name":"Hilda the Breaker","sub":"","zone":"Tirisfal Glades","x":22,"y":47.3,"mapID":1420,"way":"/way #1420 22 47.3 Hilda the Breaker"}},{"id":97960,"title":"Camping 101: Skinning","level":6,"zone":"Camping","group":0,"complete":false,"failed":false,"objectives":[{"text":"Raise your Skinning skill to 20","done":false}],"turnIn":{"kind":"npc","name":"Rand Rhobart","sub":"","zone":"Tirisfal Glades","x":65.6,"y":60,"mapID":1420,"way":"/way #1420 65.6 60 Rand Rhobart"}},{"id":97959,"title":"Camping 101: Mining","level":6,"zone":"Camping","group":0,"complete":false,"failed":false,"objectives":[{"text":"Raise your Mining skill to 20","done":false}],"turnIn":{"kind":"npc","name":"Brom Killian","sub":"","zone":"Undercity","x":56,"y":37.5,"mapID":1458,"way":"/way #1458 56 37.5 Brom Killian"}},{"id":1885,"title":"Mennet Carkad","level":10,"zone":"Rogue","group":0,"complete":true,"failed":false,"objectives":[],"turnIn":{"kind":"npc","name":"Mennet Carkad","sub":"","zone":"Undercity","x":83.5,"y":69.1,"mapID":1458,"way":"/way #1458 83.5 69.1 Mennet Carkad"}}],"items":[{"id":6948,"name":"Hearthstone","count":1,"quality":1,"type":"Miscellaneous","subType":"Junk","classId":15,"bound":true},{"id":1251,"name":"Linen Bandage","count":18,"quality":1,"type":"Consumable","subType":"Vendas","classId":0,"ah":14,"ahDays":0,"vendor":10},{"id":7005,"name":"Skinning Knife","count":1,"quality":1,"type":"Weapon","subType":"Miscellaneous","classId":2,"equipLoc":"INVTYPE_WEAPON","subclassId":14,"ilvl":4,"stats":{"DAMAGE_PER_SECOND":1.3},"ah":149,"ahDays":0,"vendor":2,"auctionGain":139},{"id":6256,"name":"Fishing Pole","count":1,"quality":1,"type":"Weapon","subType":"Fishing Poles","classId":2,"equipLoc":"INVTYPE_2HWEAPON","subclassId":20,"ilvl":1,"stats":{"DAMAGE_PER_SECOND":1},"ah":27,"ahDays":0,"vendor":4},{"id":3442,"name":"Apprentice Sash","count":1,"quality":1,"type":"Armadura","subType":"Cloth","classId":4,"equipLoc":"INVTYPE_WAIST","subclassId":1,"ilvl":12,"stats":{"RESISTANCE0_NAME":12},"vendor":44,"bound":true},{"id":2589,"name":"Linen Cloth","count":27,"quality":1,"type":"Trade Goods","subType":"Cloth","classId":7,"ah":39,"ahDays":0,"vendor":13,"auctionGain":648},{"id":286259,"name":"Faintly Glowing Bone","count":6,"quality":1,"type":"Quest","subType":"Quest","classId":12,"bound":true},{"id":3238,"name":"Johaan's Findings","count":1,"quality":1,"type":"Quest","subType":"Quest","classId":12,"bound":true},{"id":2515,"name":"Sharp Arrow","count":124,"quality":1,"type":"Proyectil","subType":"Flecha","classId":6,"equipLoc":"INVTYPE_AMMO","subclassId":2,"ilvl":15,"reqLevel":10,"stats":{"DAMAGE_PER_SECOND":1.2},"ah":3,"ahDays":0,"auctionGain":248},{"id":8180,"name":"Hunting Bow","count":1,"quality":2,"type":"Weapon","subType":"Arcos","classId":2,"equipLoc":"INVTYPE_RANGED","subclassId":2,"ilvl":11,"reqLevel":6,"stats":{"DAMAGE_PER_SECOND":4.6,"ATTACK_POWER_VS_BEAST":3},"ah":2500,"ahDays":0,"vendor":240,"auctionGain":2135},{"id":268801,"name":"Bottle of Whispering Elixir","count":8,"quality":1,"type":"Quest","subType":"Quest","classId":12,"bound":true},{"id":9754,"name":"Gypsy Cloak","count":1,"quality":1,"type":"Armadura","subType":"Cloth","classId":4,"equipLoc":"INVTYPE_CLOAK","subclassId":1,"ilvl":11,"reqLevel":6,"stats":{"RESISTANCE0_NAME":10},"ah":200,"ahDays":0,"vendor":70,"auctionGain":120},{"id":1505,"name":"Warped Cloak","count":1,"quality":0,"type":"Armadura","subType":"Cloth","classId":4,"equipLoc":"INVTYPE_CLOAK","subclassId":1,"ilvl":12,"reqLevel":7,"stats":{"RESISTANCE0_NAME":10},"ah":69,"ahDays":0,"vendor":48},{"id":159,"name":"Refreshing Spring Water","count":1,"quality":1,"type":"Consumable","subType":"Food & Drink","classId":0,"ah":5,"ahDays":0,"vendor":1},{"id":286269,"name":"Glowing Crystal Fragment","count":1,"quality":1,"type":"Quest","subType":"Quest","classId":12,"bound":true},{"id":118,"name":"Minor Healing Potion","count":1,"quality":1,"type":"Consumable","subType":"Potion","classId":0,"ah":13,"ahDays":0,"vendor":5}],"equipment":[{"id":6508,"slot":"Back","name":"Infantry Cloak","quality":1,"slotKey":"BackSlot","equipLoc":"INVTYPE_CLOAK","classId":4,"subclassId":1,"ilvl":9,"reqLevel":4,"stats":{"RESISTANCE0_NAME":8},"ah":100,"ahDays":0,"vendor":34},{"id":281284,"slot":"Chest","name":"Howlhide Vest","quality":2,"slotKey":"ChestSlot","equipLoc":"INVTYPE_CHEST","classId":4,"subclassId":2,"ilvl":11,"stats":{"AGILITY":2,"RESISTANCE0_NAME":58},"vendor":155},{"id":2105,"slot":"Shirt","name":"Thug Shirt","quality":1,"slotKey":"ShirtSlot","equipLoc":"INVTYPE_BODY","classId":4,"subclassId":0,"ilvl":1,"ah":8799,"ahDays":0,"vendor":1},{"id":1504,"slot":"Wrist","name":"Warped Leather Bracers","quality":0,"slotKey":"WristSlot","equipLoc":"INVTYPE_WRIST","classId":4,"subclassId":2,"ilvl":11,"reqLevel":6,"stats":{"RESISTANCE0_NAME":23},"ah":89,"ahDays":0,"vendor":32},{"id":5939,"slot":"Hands","name":"Sewing Gloves","quality":1,"slotKey":"HandsSlot","equipLoc":"INVTYPE_HAND","classId":4,"subclassId":2,"ilvl":8,"stats":{"RESISTANCE0_NAME":28},"vendor":20},{"id":2173,"slot":"Waist","name":"Old Leather Belt","quality":1,"slotKey":"WaistSlot","equipLoc":"INVTYPE_WAIST","classId":4,"subclassId":2,"ilvl":5,"stats":{"RESISTANCE0_NAME":19},"vendor":6},{"id":3272,"slot":"Legs","name":"Zombie Skin Leggings","quality":1,"slotKey":"LegsSlot","equipLoc":"INVTYPE_LEGS","classId":4,"subclassId":2,"ilvl":5,"stats":{"RESISTANCE0_NAME":29},"vendor":13},{"id":2963,"slot":"Feet","name":"Burnt Leather Boots","quality":1,"slotKey":"FeetSlot","equipLoc":"INVTYPE_FEET","classId":4,"subclassId":2,"ilvl":9,"reqLevel":4,"stats":{"RESISTANCE0_NAME":34},"ah":500,"ahDays":1,"vendor":41},{"id":2494,"slot":"Main Hand","name":"Stiletto","quality":1,"slotKey":"MainHandSlot","equipLoc":"INVTYPE_WEAPON","classId":2,"subclassId":15,"ilvl":8,"reqLevel":3,"stats":{"DAMAGE_PER_SECOND":3.3},"ah":1299,"ahDays":0,"vendor":80},{"id":2138,"slot":"Off Hand","name":"Sharpened Letter Opener","quality":0,"slotKey":"SecondaryHandSlot","equipLoc":"INVTYPE_WEAPON","classId":2,"subclassId":15,"ilvl":7,"reqLevel":2,"stats":{"DAMAGE_PER_SECOND":2.1},"ah":85,"ahDays":0,"vendor":38},{"id":2947,"slot":"Ranged","name":"Small Throwing Knife","quality":1,"slotKey":"RangedSlot","equipLoc":"INVTYPE_THROWN","classId":2,"subclassId":16,"ilvl":3,"stats":{"DAMAGE_PER_SECOND":1},"ah":500,"ahDays":0,"vendor":8}]},"stats":{"primary":[28,37,29,20,29],"primaryNames":["Strength","Agility","Stamina","Intellect","Spirit"],"armor":273,"attackPower":69,"rangedAttackPower":66,"spellPower":0,"healing":0,"crit":8.57,"spellCrit":0,"dodge":17.09,"health":252,"mana":0,"labels":{"ATTACK_POWER_VS_BEAST":"Attack Power when fighting Beasts","DAMAGE_PER_SECOND":"damage per second","AGILITY":"Agility","RESISTANCE0_NAME":"Armor"}},"professions":[{"name":"Mining","rank":8,"max":75,"icon":"trade_mining"},{"name":"Skinning","rank":1,"max":75,"icon":"inv_misc_pelt_wolf_01"},{"name":"First Aid","rank":54,"max":75,"icon":"spell_holy_sealofsacrifice"},{"name":"Cooking","rank":1,"max":75,"icon":"inv_misc_food_15"}],"counts":{"quests":7,"questsReady":5,"skills":4,"equipment":11,"bagItems":16,"equipmentLow":9,"bagFree":47,"bagSlots":64},"collapsedHeaders":[],"questieDB":true,"auction":{"addon":"Auctionator","realm":"PvP Horde","count":26401,"newestAt":1796022000000},"market":{"total":399,"lastAt":1796022000000,"scanAt":1796068237000},"huellas":{"since":1796009343,"days":[{"date":"2026-11-29","sessions":[[73743,73902],[74509,86398]],"played":11831,"m":{"pie":30820,"montura":0,"vuelo":0,"nado":99,"fantasma":1947},"total":32866,"jumps":1717,"falls":0,"still":931,"afk":0,"levels":[1,9],"xp":26584,"quests":34,"mobs":223,"deaths":4,"goldIn":9932,"goldOut":1749,"items":497,"fish":0,"route":[{"t":73748,"place":"Shadow Grave","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":74688,"place":"Deathknell","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":76967,"place":"Night Web's Hollow","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":77238,"place":"Deathknell","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":78195,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":78253,"place":"Solliden Farmstead","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":78507,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":78864,"place":"Stillwater Pond","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":78916,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":78974,"place":"Cold Hearth Manor","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":79024,"place":"Stillwater Pond","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":79043,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":79053,"place":"Cold Hearth Manor","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":79102,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":79133,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":79476,"place":"Gallows' End Tavern","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":79582,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":79726,"place":"Gallows' End Tavern","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":79882,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":79896,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":80046,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":80112,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":80331,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":80616,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":80957,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":81003,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":82026,"place":"Deathknell","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":82090,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":82099,"place":"Solliden Farmstead","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":82497,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":82583,"place":"Solliden Farmstead","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":82676,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":82738,"place":"Stillwater Pond","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":82813,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":82833,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":83030,"place":"Gallows' End Tavern","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":83076,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":83146,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":83225,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":83424,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":83708,"place":"Garren's Haunt","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":83770,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84070,"place":"Garren's Haunt","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84323,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84343,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84365,"place":"Garren's Haunt","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84424,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84441,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84464,"place":"Garren's Haunt","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84617,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84635,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84658,"place":"Garren's Haunt","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":84719,"place":"North Coast","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":85322,"place":"Garren's Haunt","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":85366,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":85398,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":85460,"place":"Brill Town Hall","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":85508,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":85608,"place":"Gallows' End Tavern","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":85681,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":85691,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":85766,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":85861,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":85936,"place":"Agamand Mills","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":86391,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false}],"firsts":["Shadow Grave","Deathknell","Night Web's Hollow","Tirisfal Glades","Solliden Farmstead","Stillwater Pond","Cold Hearth Manor","Brill","Gallows' End Tavern","Garren's Haunt","North Coast","Brill Town Hall","Agamand Mills"],"flights":[],"dungeons":[],"slept":null,"trail":["sBsWAcz","sBsVAcz","sBsVAczBsVAc3BsYAc6BsVAc2BsYAc6BseAcoBsmAcgBspAcHBsmAcMBsgAcNBsmAcMBspAb+BstAb8BspAb8BsqAcBBsuAb3BsxAb7BstAb4BstAb8BsoAb9BssAb7BsqAb/BssAb6BspAb3BspAcEBsiAcNBssAcOBssAcJBsqAcOBssAcSBs0AcXBs5AcSBs+AcSBs6AcSBs1AcbBs5AceBtCAcZBtBAcVBtKAcWBtMAcIBtLAcEBtGAcIBtPAcLBs7AcRBs7AcLBtCAcBBtGAcEBs/Ab8Bs1Ab+BtJAbcBtOAbZBs6AbgBs2AbgBs3AbkBszAblBs3AbuBs7AbwBs/AbvBs2Ab/Bs0Ab6BsfAcDBsYAcHBscAcKBshAcIBsmAcLBsiAcNBsrAcMBsnAcKBsqAcNBs6AcMBs9AcFBtCAcCBtAAb9Bs9Ab7Bs3Ab7Bs0Ab4Bs2Ab8BsxAb8BsuAcABsrAb+BsnAcJBsiAcNBstAcOBsfAcNBspAcNBstAcJBsqAcEBsrAb+Bs1Ab/BszAcHBsvAcLBspAcKBsgAcBBsbAb2BsbAbwBsgAbnBscAbNBsZAbJBsVAbLBsUAbPBsQAbSBsMAbQBsFAbbBsIAbfBrvAbhBrrAbgBrwAbhBruAbnBrwAbjBrrAbhBsIAbgBsWAb0BsgAcDBsrAcMBsgAcOBsqAcPBstAcLBtMAcWBtUAchBtaAcjBtcAcfBtZAcjBtVAciBtXAcdBtUAcf","fBsgAcEBs3AcEBtIAcOBtPAcY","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","sBw5AYpBw4AYhBwzAYiBw2AYl","fBwgAabBwnAaQBw1AaKBw3AZyBw8AZWBw1AYqBwxAYj","sBwxAYjBwuAYdBwyAYdBw1AYgBw2AYcBwuAYTBwyAYWBwzAYcBw3AYf","fBwfAacBwkAaZBwoAaOBw3AaJBwzAZWBwzAY+Bw1AYlBwyAYe","sBwyAYeBw1AYZBxGAYVBxJAYTBxHAYPBxDAYWBxAAYTBxAAYOBw9AYKBxBAYPBw/AYTBw7AYQBxEAYJBxFAYFBxJAYNBxOAYPBxKAYNBxOAYJBxMAYNBxYAYCBxRAYIBxOAYRBxHAYHBxQAYNBxPAYTBxLAYWBxNAYSBxLAYNBxJAYSBxTAYVBxRAYRBxLAYPBxOAYUBxUAYTBxLAYjBxHAYmBxHAYyBxQAZCBxNAZHBxQAZaBxPAZmBxGAZ2BxDAaCBw6AaQBw8AaWBxEAafBxHAarBxCAauBxMAauBxPAapBxNAalBxSAalBxOAalBxPAaqBxKAatBxEAatBxAAawBxFAatBxIAayBxNAayBxNAauBxSAazBxWAazBxZAavBxWAa0BxfAa7BxxAbUBx8AbjBxeAa8BxPAayBxOAajBxSAalBxNAalBxPAapBxMAauBwiAajBwdAaZBwYAaWBwNAakBv7AaoBvfAaeBvYAadBvPAaWBu/AZpBu6AZgBu8AZSBu+AZWBu6AZYBvAAZXBvFAZbBvHAZmBvIAZgBvMAZmBvUAZsBvYAZqBvXAZvBvbAZzBvfAZzBvaAZ2BvbAZ7BvRAZ5BvbAZ9BvYAZ4BvcAZtBvmAZ0BvbAZ2BvYAZzBvaAZuBvfAZwBvbAZzBvKAZvBu6AZwBu7AZ0Bu3AZwBuzAZv"],"trailTimes":"","deathsAt":[{"t":77558,"x":699.5,"y":182.4},{"t":84321,"x":722.5,"y":156.5},{"t":84422,"x":722.2,"y":157.3},{"t":84614,"x":722.1,"y":156.4}],"kills":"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","killNames":["Duskbat","Mindless Zombie","Wretched Zombie","Young Scavenger","Mangy Duskbat","Ragged Scavenger","Rattlecage Skeleton","Young Night Web Spider","Night Web Spider","Scarlet Convert","Scarlet Initiate","Meven Korgal","Scarlet Convert","Scarlet Initiate","Samuel Fipps","Tirisfal Farmhand","Scarlet Warrior","Decrepit Darkhound","Cursed Darkhound","Captured Scarlet Zealot","Greater Duskbat","Ravaged Corpse","Rotting Dead","Tirisfal Farmer","Scarlet Warrior","Rot Hide Gnoll","Rot Hide Graverobber","Rot Hide Mongrel","Vile Fin Minor Oracle","Vile Fin Puddlejumper","Darkeye Bonecaster","Rattlecage Soldier","Devlin Agamand"],"pvp":[]},{"date":"2026-11-30","sessions":[[0,6159],[6628,6656],[39722,39792],[44027,46152],[48220,49990]],"played":10122,"m":{"pie":20125,"montura":0,"vuelo":0,"nado":0,"fantasma":3473},"total":23598,"jumps":697,"falls":0,"still":2615,"afk":0,"levels":[9,12],"xp":19939,"quests":18,"mobs":107,"deaths":8,"goldIn":14868,"goldOut":4201,"items":162,"fish":0,"route":[{"t":0,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":41,"place":"Agamand Mills","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":426,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":437,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":489,"place":"Agamand Mills","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":936,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":942,"place":"Garren's Haunt","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":1560,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":1596,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":1672,"place":"Gallows' End Tavern","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":1808,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":1872,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":2878,"place":"Ruins of Lordaeron","zone":"Undercity","via":"","died":false,"first":true},{"t":2926,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":3453,"place":"Ruins of Lordaeron","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":3544,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":3792,"place":"Ruins of Lordaeron","zone":"Undercity","via":"","died":false,"first":false},{"t":3842,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":4033,"place":"Balnir Farmstead","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":4270,"place":"The Bulwark","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":4275,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":4297,"place":"Balnir Farmstead","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":4619,"place":"Crusader Outpost","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":5014,"place":"The Bulwark","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5033,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5044,"place":"Balnir Farmstead","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5073,"place":"Crusader Outpost","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5198,"place":"Venomweb Vale","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":5411,"place":"Crusader Outpost","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5446,"place":"Balnir Farmstead","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5506,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5648,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5742,"place":"Gallows' End Tavern","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5797,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5847,"place":"Gallows' End Tavern","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5903,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":5997,"place":"Gallows' End Tavern","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":44052,"place":"Brill","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":44077,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":44155,"place":"Stillwater Pond","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":44206,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":44402,"place":"Solliden Farmstead","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":44492,"place":"Tirisfal Glades","zone":"Tirisfal Glades","via":"","died":false,"first":false},{"t":45066,"place":"Bandarion Keep","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":45587,"place":"Whispering Forest","zone":"Tirisfal Glades","via":"","died":false,"first":true},{"t":46115,"place":"Shadowvale","zone":"Tirisfal Glades","via":"","died":false,"first":true,"causes":[{"name":"Merodeador vallesombra","spell":"","amount":15,"env":""}]},{"t":49147,"place":"Whispering Forest","zone":"Tirisfal Glades","via":"","died":false,"first":false}],"firsts":["Ruins of Lordaeron","Balnir Farmstead","The Bulwark","Crusader Outpost","Venomweb Vale","Bandarion Keep","Whispering Forest","Shadowvale"],"flights":[],"dungeons":[],"slept":null,"trail":["sBuvAZuBuyAZqBuuAZlBuxAZbBuwAZgBu5AZnBu/AZnBvAAZbBvCAZZBvHAZaBvDAZeBu3AZJBudAYtBuZAYsBuWAYpBuhAYkBuoAYaBu3AYWBuzAYXBu0AYcBu5AYVBu1AYVBu0AYZBu4AYbBu6AYYBu2AYVBuuAYc","fBwgAacBwiAaXBwLAaRBvvAaPBvjAaRBvVAaYBvRAaYBvLAaPBu2AZNButAYl","sButAYlBuvAYhBuuAYdBvAAYvBvLAYuBvPAY2BvCAY+BuzAY8","sBuzAY8BvOAZABvVAZEBvaAZCBveAZDBvYAZCBvZAY9BviAY2BvlAYxBvoAY2BvzAY0BwCAYsBwNAYuBwSAYxBwdAY0BwYAY6BwcAY9BwdAY3BwnAYxBw4AYfBxGAZIBxOAZRBxQAZwBxVAZ7BxRAaMBxVAajBxTAapBxOAatBw3AaqBxKAavBxUAa1BxYAasBxVAa1BxMAauBxOAaqBxNAalBxSAalBxNAalBxPAawBxTAa1BxGAbCBwgAbYBwbAbjBwcAbeBwYAbgBwbAbuBwdAbqBwiAbs","fBxbAcaBxXAcEBxAAb8BwnAbv","sBwnAbvBweAbzBwPAcGBwFAcNBwCAcWBwGAcXBwKAchBv5AcfBvzAcYBvsAcYBvyAcaBv1AcjBvwAchBvvAcmBvyAcbBv4AcZBwDAcaBwAAcVBwJAcJBwHAcFBv2AcSBv4AcOBv7AcSBv2AcVBv3AcPBv3AcZBvzAcYBv2AcWBv0AcZBv9AcOBv+AcTBwLAb/BwNAb1BwYAboBwhAbeBwzAbIBxNAa4BxMAatBxWAa7BxoAbdBxsAbhBx5AbkBx7AboByGAbrByZAbrByaAb0ByeAb4","fBxcAcaBxeAcXBxXAcLBxZAcEByFAcCByXAcIByfAcHByiAb/","sByiAb/BykAb7ByhAb/ByfAbnBydAbiBybAbyBymAb7ByqAb5BypAb+BywAcGBypAcABytAcCByrAb+BysAcCByoAb/ByqAcDBymAcNByiAcLByhAcHByiAcMBydAcLBycAcPByWAcOByWAcSByRAcTByUAcLByfAcHByjAcJBycAcIByZAcF","fBxcAcbBxhAcRBxZAcPBxZAcJBxdAcEBx9AcBByMAcF","sByMAcFByYAcI","fBxdAcaBxZAcLBxaAcFByCAcJByXAcJ","sByXAcJByYAcDBySAcLByPAcIByVAcLBybAcKBykAcCByqAcDBzBAb5BzJAbwBzaAbvBzdAbyBziAbwBzrAb0BzjAbxBzpAbyBzwAbqBzeAbrBzdAbw","fB0kAcjB0gAclB0IAcPBz/AcBBzwAb7BzjAby","sBzjAbyBzcAbpBzYAbqBzWAbzBzdAbkBziAbhBzhAbcBzdAblBzlAbuBzuAb1BzsAbxBzsAbnBzoAbbBzwAbNBzvAbIBz8AbCB0GAa9Bz+AbDB0BAbMB0FAbMB0BAbLBz+AbGBzzAbGBzzAbBB0AAbCBz+AbFB0EAbMB0IAbKB0CAbIB0GAbH","fB0kAckB0nAcnB0hAcPB0hAcDB0jAb1B0ZAblB0OAbPB0KAbJB0DAbK","sB0DAbKB0RAbFB0bAa9B0mAa+B0vAbGB00AbGB0zAbCB03Aa+B02AayB08AaoB08AajB01AabB1CAanB1IAaqB1IAawB0xAa5B0oAa3B0OAbJB0JAbNBz3AbSBzwAbYBzoAbcBzkAbjBzAAbvBy4AboBy0AboBynAbkByIAbnBx+AblBx+AbpBx6AbgBxRAa1BxOAavBxJAatBxAAawBxGAatBxRAazBxWAazBxXAauBxWAazBxRAa0BxWAazBxYAarBxZAawBxXAarBxYAavBxYAaqBxWAa0BxaAa0BxaAapBxVAaoBxQAasBxOAaoBxRAayBxVAa0BxYAaqBxWAa0BxLAaxBw1AalBwyAagBw7AaoBxNAauBxVAa0BxZAawBxVAav","sBxWAat","sBxWAat","sBxWAatBxWAaoBxXAayBxSAa0BxOAawBxTAa0BxXAaz","sBxYAavBxWAarBxXAaxBxVAa1BxBAarBwiAavBwLAawBwBAapBv/AakBvwAacBvYAaaBu5AacBunAafBucAabBuLAaWBt6AaOBtuAaRBtqAaVBsuAaS","sBsuAaSBsiAaVBsXAaKBsLAaIBrsAaIBrmAaUBrZAafBrGAadBq/AaSBrCAaCBrIAaBBrCAZ/BrHAaCBrCAZ6Bq/AZ+BrBAZ6BrFAZ9","sBrEAZ9BrJAZ/BrDAaBBq/AaHBrDAaBBrIAaBBrFAZ8BrAAZ8BrFAZ9BrHAaCBrCAaDBrDAaMBqzAaJBq7AaQBrDAalBq+Aa3Bq8Aa9Bq3Aa7Bq7Aa9Bq5AbCBq/AbTBq4AbnBqkAb9BqZAcBBqMAcLBqBAcMBp1AcIBp3AcEBpmAcKBpjAcP","sBpjAcPBpmAcKBphAcKBpdAcO","fBqYAcWBqOAcTBp+AcSBp2AcUBpnAcPBpoAcK","sBpoAcKBpjAcOBpWAcKBpMAcLBpIAcJBpIAcFBpEAcEBpEAb7BpHAb4BpFAbzBpGAb9BpCAbyBpFAb3BpEAcIBo+AcJBpFAcQBpJAciBpMAcPBpjAcKBqGAcHBq3AbsBq5Abn"],"trailTimes":"","deathsAt":[{"t":424,"x":708.6,"y":156.4},{"t":1976,"x":720.1,"y":177.1},{"t":2876,"x":732.7,"y":178.7},{"t":3775,"x":732,"y":179.4},{"t":3867,"x":732.2,"y":179.9},{"t":4268,"x":738.8,"y":177.7},{"t":5012,"x":742.9,"y":173.6},{"t":48578,"x":674.9,"y":180.7,"by":{"name":"Shadowvale Lurcher","spell":"","amount":15,"env":""}}],"kills":"BuyAZtAADABBuxAZoAAXABButAZnAAmACBuxAZhAA5ABBuxAZbABNABBvAAZpABsABBvDAZWACEABBvEAZdACZABBuWAYqAD0ADBu0AYWAGXAEButAYeAI/AEBuyAY7AKtAFBuzAY6AK5ABBveAZDAMOABBveAZDANFAGBwfAYxATWAHBw5AYeAXkAIBwCAcMAgKAJBwGAcXAgnAJBwLAcjAg5AKBv4AcgAhZAJBvzAcYAhvAJBvzAcXAiEAJBvxAcYAiZALBv0AccAi7AKBv1AcdAjYAJBv2AckAjqAJBvvAckAj8AJBv5AcZAkVAMBv4AcYAkrAJBv/AcXAlBAKBwIAcKAlWAJBv3AcSAl/AJBv7AcSAmUAJBv1AcNAmyAJBvzAcZAnSAJBv2AcWAnnALBv9AcRAoNAJBydAb3AsGANBynAb6AviAOByoAb9AwNAPBywAcFAw5AOBywAcCAxWAQBytAcCAyEAOByoAb/AzDANByiAcKAzpANByiAcKA0jANBycAcMA1MAOByVAcOA14ANByRAcUA2hANByTAcJA3GANByiAcKA33ARByiAcJA4AAQByiAcKA6NAOByYAcCA6/AOBySAcJA9xARBzKAbwA+7ASBzdAbyA/ZATBznAbyBAGATBzjAbxBAhAUBzrAbvBA4ATBzxAbqBBcATBzsAbpBCCAUBzeAbrBCmAUBzWAbtBEFAUBzVAb0BEZATBzeAbiBFCAUBzjAbfBFcATBzgAbYBF7AUBzdAbiBGWAUBzqAbyBGzATBzwAb1BHSATBzvAboBHvAUBz/AbIBJMAJB0BAbMBJtAVB0EAbNBKEAJBz1AbABLvAVBz9AbBBMJAJBz+AbBBMbAVB0FAbKBNXAVB0EAbJBQhAWB0EAbJBQjAVB0oAa+BRgAXB00AbGBR6AXB0zAa/BSRAXB02AayBSpAXB08AaoBTAAXB05AadBTRAYB1JAatBULAXBxYAaoBb0AZBp3AcILQIAaBpeAcLLyWAbBpdAcQLy+AcBpdAcNL0XAbBpdAcPL5JAbBpYAcML5aAcBpIAcFL6BAABpKAcFL6OAbBpEAcCL6nAbBpEAb7L67AcBpEAb4L7NAcBpFAbyL7kAcBpEAb2L8VAcBo9AcJL9PAcBpAAcQL9nAbBpLAcbL+sAbBqAAcIMAUAd","killNames":["Darkeye Bonecaster","Rattlecage Soldier","Thurman Agamand","Gregor Agamand","Cracked Skull Soldier","Nissa Agamand","Rot Hide Mongrel","Maggot Eye","Scarlet Zealot","Scarlet Missionary","Captain Perrine","Scarlet Missionary","Dark Neophyte","Dark Enforcer","Dark Neophyte","Decrepit Darkhound","Dark Enforcer","Vampiric Duskbat","Bleeding Horror","Wandering Spirit","Scarlet Friar","Captain Vachon","Vicious Night Web Spider","Sri'skulk","Captured Mountaineer","Tarnished Drudge","Shadowvale Lurcher","Shadowvale Mystic","Tarnished Zealot"],"pvp":[]}],"knownBefore":10,"discovered":22},"mapFrame":{"world":[1002,668],"continents":[{"cont":0,"mapID":1415,"x0":7466.60009765625,"y0":16000,"x1":-16000,"y1":-19199.900390625,"rect":[0.3714831173419952,1.159155130386353,0.08150118589401245,0.8690999746322632]},{"cont":1,"mapID":1414,"x0":12799.900390625,"y0":17066.599609375,"x1":-11733.2998046875,"y1":-19733.2109375,"rect":[-0.1858932375907898,0.6340912580490112,0.06767673790454865,0.8877435326576233]}],"cities":[{"mapID":1453,"rect":[0.6909628510475159,0.7298431992530823,0.6004596948623657,0.6393364667892456],"art":[1002,668],"tile":[256,256],"files":[8038833,8038837,8038838,8038839,8038840,8038841,8038842,8038843,8038844,8038834,8038835,8038836]},{"mapID":1454,"rect":[0.2764021754264832,0.307655394077301,0.4195281863212585,0.4507961273193359],"art":[1002,668],"tile":[256,256],"files":[8093509,8093513,8093514,8093515,8093516,8093517,8093518,8093519,8093520,8093510,8093511,8093512]},{"mapID":1455,"rect":[0.7454849481582642,0.7631768584251404,0.4854545891284943,0.5031623840332031],"art":[1002,668],"tile":[256,256],"files":[8062942,8062946,8062947,8062948,8062949,8062950,8062951,8062952,8062953,8062943,8062944,8062945]},{"mapID":1456,"rect":[0.182877391576767,0.206134557723999,0.5239494442939758,0.5472089052200317],"art":[1002,668],"tile":[256,256],"files":[8096388,8096392,8096393,8096394,8096395,8096396,8096397,8096398,8096399,8096389,8096390,8096391]},{"mapID":1457,"rect":[0.1289164125919342,0.1524985134601593,0.1533022522926331,0.1768925786018372],"art":[1002,668],"tile":[256,256],"files":[8085593,8085597,8085598,8085599,8085600,8085601,8085602,8085603,8085604,8085594,8085595,8085596]},{"mapID":1458,"rect":[0.7099772691726685,0.7314453125,0.2690705955028534,0.2905541360378265],"art":[1002,668],"tile":[256,256],"files":[8067697,8067701,8067702,8067703,8067704,8067705,8067706,8067707,8067708,8067698,8067699,8067700]}],"zones":{"1411":[0.2381189167499542,0.355936586856842,0.4350898265838623,0.552919328212738],"1412":[0.1391483545303345,0.2762773633003235,0.4866228699684143,0.623742401599884],"1413":[0.1359452903270721,0.3617392778396606,0.4416358768939972,0.6674758791923523],"1416":[0.711988091468811,0.7746440172195435,0.2817554473876953,0.3444055318832398],"1417":[0.7489103674888611,0.8294678926467896,0.3365742266178131,0.4171243607997894],"1418":[0.7760425209999084,0.831705629825592,0.5297686457633972,0.5854265093803406],"1419":[0.7573017477989197,0.8322650194168091,0.686743438243866,0.7616997957229614],"1420":[0.6616395711898804,0.7627561688423157,0.2033029794692993,0.3044101297855377],"1421":[0.6523158550262451,0.746299684047699,0.2761616706848145,0.3701367676258087],"1422":[0.7201930284500122,0.8164145946502686,0.2191053628921509,0.3153179883956909],"1423":[0.7800052165985107,0.8762733936309814,0.2081974744796753,0.3044101297855377],"1424":[0.7056479454040527,0.7772546410560608,0.318674236536026,0.3902743458747864],"1425":[0.7647607922554016,0.8509126901626587,0.282874196767807,0.3690180480480194],"1426":[0.689191460609436,0.79939866065979,0.4622240364551544,0.5724210739135742],"1427":[0.7367427349090576,0.7866716384887695,0.5368307828903198,0.586755096912384],"1428":[0.7354840040206909,0.8010303378105164,0.5680859088897705,0.6336027979850769],"1429":[0.6951586604118347,0.7728258967399597,0.5985718965530396,0.6762551665306091],"1430":[0.7481644153594971,0.8041071891784668,0.6632496118545532,0.7191872596740723],"1431":[0.7108692526817322,0.7712874412536621,0.6582152843475342,0.7186278700828552],"1432":[0.7741312384605408,0.835854709148407,0.4827111661434174,0.5444522500038147],"1433":[0.7671383619308472,0.8157153129577637,0.6198980808258057,0.6684938669204712],"1434":[0.6798210144042969,0.8226149082183838,0.7069509625434875,0.8497315645217896],"1435":[0.7792593240737915,0.8305867314338684,0.6549988985061646,0.706321656703949],"1436":[0.6620125770568848,0.7403324246406555,0.6475871801376343,0.7258997559547424],"1437":[0.7382346391677856,0.8307732343673706,0.4041888117790222,0.4966955780982971],"1438":[0.1093921959400177,0.2228462994098663,0.1000555455684662,0.2134978175163269],"1439":[0.128842830657959,0.2747918367385864,0.2169798165559769,0.362943559885025],"1440":[0.1565099954605103,0.285004585981369,0.3393359184265137,0.4678202271461487],"1441":[0.2040455937385559,0.302087664604187,0.6281297206878662,0.7261816263198853],"1442":[0.1220652535557747,0.2308771908283234,0.3980417549610138,0.5068878531455994],"1443":[0.1000615358352661,0.2002390176057816,0.4804249405860901,0.5806357264518738],"1444":[0.07313704490661621,0.2279990315437317,0.5746468305587769,0.7295243144035339],"1445":[0.2161151617765427,0.3330972492694855,0.5635045766830444,0.6804983615875244],"1446":[0.1992641687393189,0.3530120551586151,0.691919207572937,0.8456825613975525],"1447":[0.2674108445644379,0.3804007172584534,0.316981703042984,0.4300061464309692],"1448":[0.1578098088502884,0.2859330177307129,0.2570920288562775,0.385228157043457],"1449":[0.1825059950351715,0.2649504840373993,0.6949833631515503,0.7774361371994019],"1450":[0.2251673191785812,0.2766023278236389,0.211687296628952,0.2631506323814392],"1451":[0.1378485560417175,0.2154652774333954,0.6947047710418701,0.7723524570465088],"1452":[0.2014459371566773,0.3596502840518951,0.2102944701910019,0.3685147166252136],"1453":[0.6909628510475159,0.7298431992530823,0.6004596948623657,0.6393364667892456],"1454":[0.2764021754264832,0.307655394077301,0.4195281863212585,0.4507961273193359],"1455":[0.7454849481582642,0.7631768584251404,0.4854545891284943,0.5031623840332031],"1456":[0.182877391576767,0.206134557723999,0.5239494442939758,0.5472089052200317],"1457":[0.1289164125919342,0.1524985134601593,0.1533022522926331,0.1768925786018372],"1458":[0.7099772691726685,0.7314453125,0.2690705955028534,0.2905541360378265],"2482":[0.2149546295404434,0.2923392057418823,0.2848084568977356,0.3621775507926941],"2548":[0.7718468904495239,0.880375862121582,0.5491370558738708,0.6576558947563171],"2652":[0.149268239736557,0.1949469447135925,0.5590475797653198,0.6047309041023254]}},"errors":[],"_demo":{"linen":{"id":2589,"name":"Linen Cloth","price":39,"prevPrice":22,"chg":0.7727272727272727,"qty":13706,"vendor":13,"low":22,"high":39,"days":4}},"characters":[{"key":"Grimbol-Demo","name":"Grimbol","surname":"","className":"Rogue","classFile":"ROGUE","race":"Undead","level":12,"zone":"Tirisfal Glades","portrait":"achievement_character_undead_male","portraitArt":null,"classIcon":"classicon_rogue","updatedAt":1796071991176,"last":true}]} };
  window.__CTX = CTX[window.__LANG];
  // El personaje de ejemplo por su clave (stub.js cambia de uno a otro si hubiera más)
  window.__CTXS = { [window.__CTX.charKey]: window.__CTX };
  window.__CHAR = window.__CTX.charKey;
  window.__ACTIVE = P.get('active') || 'c1';
  window.__ICONS = {"35":"inv_staff_08","118":"inv_potion_49","159":"inv_drink_07","193":"inv_shirt_black_01","732":"inv_misc_herb_05","765":"inv_misc_herb_10","776":"inv_weapon_shortblade_02","783":"inv_misc_pelt_wolf_ruin_02","785":"inv_jewelry_talisman_03","805":"inv_misc_bag_09_red","811":"inv_axe_07","858":"inv_potion_50","863":"inv_axe_08","878":"inv_misc_monsterspidercarapace_01","918":"inv_misc_bag_07_black","929":"inv_potion_51","944":"inv_staff_07","1015":"inv_misc_food_14","1081":"inv_misc_monsterspidercarapace_01","1179":"inv_drink_milk_01","1205":"inv_drink_09","1251":"inv_misc_bandage_15","1274":"inv_misc_herb_08","1288":"inv_misc_organ_01","1367":"inv_boots_06","1368":"inv_gauntlets_18","1369":"inv_belt_24","1414":"inv_hammer_09","1419":"inv_boots_06","1420":"inv_bracer_05","1469":"inv_sword_24","1478":"inv_scroll_07","1493":"inv_sword_24","1495":"inv_boots_05","1504":"inv_bracer_07","1505":"inv_misc_cape_08","1604":"inv_sword_22","1639":"inv_axe_04","1640":"inv_axe_18","1710":"inv_potion_52","1768":"inv_pants_09","1778":"inv_shirt_blue_01","1791":"inv_gauntlets_05","1794":"inv_chest_wolf","1822":"inv_staff_08","1935":"inv_weapon_shortblade_24","1990":"inv_mace_06","2046":"inv_weapon_shortblade_26","2072":"inv_staff_04","2099":"inv_weapon_rifle_09","2105":"inv_shirt_14","2138":"inv_weapon_shortblade_05","2139":"inv_weapon_shortblade_14","2163":"inv_sword_12","2173":"inv_belt_04","2204":"inv_sword_20","2212":"inv_shield_09","2216":"inv_shield_09","2221":"inv_shield_09","2245":"inv_helmet_05","2251":"inv_misc_monsterspidercarapace_01","2290":"inv_scroll_01","2307":"inv_boots_06","2318":"inv_misc_leatherscrap_03","2319":"inv_misc_leatherscrap_05","2320":"inv_fabric_linen_03","2367":"inv_boots_09","2447":"inv_misc_flower_02","2455":"inv_potion_70","2458":"inv_potion_42","2459":"inv_potion_95","2488":"inv_sword_20","2494":"inv_weapon_shortblade_05","2515":"inv_ammo_arrow_02","2567":"inv_weapon_shortblade_15","2581":"inv_misc_bandage_18","2589":"inv_fabric_linen_01","2592":"inv_fabric_wool_01","2632":"inv_weapon_shortblade_01","2657":"inv_misc_bag_02","2672":"inv_misc_food_14","2673":"inv_misc_food_69","2678":"inv_misc_food_wheat_02","2770":"inv_ore_copper_01","2771":"inv_ore_tin_01","2772":"inv_ore_iron_01","2773":"inv_weapon_bow_05","2783":"inv_weapon_rifle_01","2785":"inv_weapon_bow_05","2815":"inv_axe_23","2824":"inv_weapon_bow_12","2835":"inv_stone_06","2838":"inv_stone_12","2851":"inv_belt_02","2853":"inv_bracer_03","2865":"inv_pants_03","2866":"inv_chest_chain_08","2868":"inv_bracer_07","2889":"inv_scroll_03","2901":"inv_pick_02","2934":"inv_misc_pelt_bear_ruin_05","2940":"inv_misc_monsterclaw_04","2947":"inv_throwingknife_02","2962":"inv_pants_06","2963":"inv_boots_09","3012":"inv_scroll_02","3021":"inv_weapon_bow_11","3026":"inv_weapon_bow_02","3030":"inv_ammo_arrow_02","3174":"inv_misc_slime_01","3187":"inv_weapon_shortblade_03","3195":"inv_axe_10","3199":"inv_throwingaxe_06","3201":"inv_axe_17","3206":"inv_sword_20","3238":"inv_letter_02","3272":"inv_pants_wolf","3334":"inv_misc_shovel_01","3385":"inv_potion_71","3388":"inv_potion_79","3391":"inv_potion_57","3395":"inv_scroll_03","3402":"inv_misc_pelt_bear_ruin_05","3442":"inv_misc_bandana_01","3464":"inv_ammo_arrow_02","3465":"inv_ammo_bullet_02","3531":"inv_misc_bandage_17","3575":"inv_ingot_iron","3576":"inv_ingot_05","3669":"inv_misc_slime_01","3670":"inv_misc_bone_01","3674":"inv_boots_01","3676":"inv_misc_slime_01","3679":"inv_scroll_03","3682":"inv_scroll_03","3730":"inv_misc_food_14","3830":"inv_scroll_03","3857":"inv_ore_tin_01","4234":"inv_misc_leatherscrap_07","4241":"inv_misc_bag_10_green","4246":"inv_belt_04","4292":"inv_scroll_03","4306":"inv_fabric_silk_01","4324":"inv_chest_cloth_37","4347":"inv_scroll_06","4349":"inv_scroll_06","4390":"inv_misc_bomb_08","4428":"inv_misc_monsterspidercarapace_01","4456":"inv_belt_02","4470":"inv_tradeskillitem_01","4471":"inv_stone_11","4496":"inv_misc_bag_09","4536":"inv_misc_food_19","4537":"inv_misc_food_24","4538":"inv_misc_food_22","4540":"inv_misc_food_11","4561":"inv_axe_19","4575":"inv_staff_31","4594":"inv_misc_fish_04","4603":"inv_misc_fish_01","4865":"inv_misc_pelt_wolf_ruin_04","4957":"inv_misc_bag_10","4960":"inv_ammo_bullet_02","5058":"inv_egg_03","5059":"inv_gauntlets_04","5071":"inv_weapon_shortblade_09","5075":"inv_misc_gem_ruby_01","5088":"inv_misc_book_03","5107":"inv_shirt_12","5165":"inv_feather_01","5182":"inv_sword_26","5215":"inv_wand_11","5232":"inv_misc_orb_04","5306":"inv_staff_goldfeathered_01","5326":"inv_staff_02","5334":"inv_drink_10","5335":"inv_misc_bag_10","5339":"inv_misc_herb_03","5342":"inv_drink_04","5351":"inv_jewelry_ring_01","5356":"inv_spear_01","5420":"inv_shirt_07","5470":"inv_misc_bone_04","5477":"inv_misc_bowl_01","5481":"inv_misc_bone_04","5482":"inv_scroll_03","5483":"inv_scroll_03","5500":"inv_misc_gem_pearl_02","5511":"inv_stone_04","5512":"inv_stone_04","5530":"inv_misc_ammo_gunpowder_01","5566":"inv_misc_horn_01","5568":"inv_ammo_bullet_02","5570":"inv_egg_03","5571":"inv_misc_bag_09_black","5572":"inv_misc_bag_09_green","5573":"inv_misc_bag_03","5576":"inv_misc_bag_10","5633":"inv_potion_21","5640":"inv_scroll_03","5762":"inv_misc_bag_02","5763":"inv_misc_bag_10_red","5764":"inv_misc_bag_07_green","5765":"inv_misc_bag_07_black","5770":"inv_chest_cloth_29","5871":"inv_misc_foot_centaur","5880":"inv_crate_05","5897":"inv_misc_book_03","5939":"inv_gauntlets_05","5964":"inv_shoulder_08","6039":"inv_scroll_03","6052":"inv_potion_06","6124":"inv_pants_01","6139":"inv_chest_cloth_13","6219":"inv_misc_wrench_01","6238":"inv_chest_cloth_21","6241":"inv_chest_cloth_04","6256":"inv_fishingpole_02","6265":"inv_misc_gem_amethyst_02","6271":"inv_scroll_06","6289":"inv_misc_fish_32","6308":"inv_misc_fish_30","6359":"inv_misc_monsterhead_01","6361":"inv_misc_fish_25","6362":"inv_misc_fish_04","6369":"inv_scroll_03","6371":"inv_potion_38","6377":"inv_misc_note_01","6464":"spell_nature_corrosivebreath","6470":"inv_misc_monsterscales_02","6477":"inv_belt_02","6480":"inv_pants_02","6503":"inv_chest_cloth_01","6508":"inv_misc_cape_11","6522":"inv_misc_monsterhead_01","6533":"inv_misc_food_26","6563":"inv_bracer_12","6657":"inv_misc_monsterhead_04","6661":"inv_scroll_03","6684":"inv_wand_12","6712":"inv_box_01","6889":"inv_egg_01","6890":"inv_misc_food_13","6892":"inv_scroll_03","6948":"inv_misc_rune_01","7005":"inv_weapon_shortblade_01","7074":"inv_misc_bone_06","7096":"inv_feather_16","7282":"inv_pants_02","7406":"inv_belt_03","7412":"inv_gauntlets_22","7414":"inv_pants_07","7419":"inv_misc_cape_15","7420":"inv_crown_01","7441":"inv_helmet_15","7459":"inv_shoulder_27","7460":"inv_misc_cape_16","7461":"inv_bracer_07","7462":"inv_belt_26","7494":"inv_belt_25","7541":"inv_gauntlets_29","7676":"inv_drink_milk_05","7930":"inv_chest_plate10","7946":"inv_hammer_17","7964":"inv_stone_sharpeningstone_04","7974":"inv_misc_food_51","7976":"inv_scroll_03","8067":"inv_ammo_bullet_02","8068":"inv_ammo_bullet_02","8069":"inv_ammo_bullet_02","8180":"inv_weapon_bow_03","8184":"inv_wand_11","8190":"inv_sword_10","8194":"inv_hammer_06","8196":"inv_sword_36","8197":"inv_boots_05","8198":"inv_bracer_06","8204":"inv_gauntlets_24","8209":"inv_boots_05","8210":"inv_shoulder_18","8211":"inv_chest_cloth_06","8212":"inv_pants_14","8213":"inv_boots_07","8214":"inv_helmet_10","8215":"inv_misc_cape_03","8223":"inv_sword_43","8226":"inv_sword_18","8365":"inv_misc_fish_02","8402":"inv_scroll_06","8766":"inv_potion_01","8839":"inv_misc_herb_14","8951":"inv_potion_65","9301":"inv_scroll_06","9385":"inv_sword_41","9392":"inv_sword_26","9426":"inv_weapon_bow_01","9490":"inv_sword_37","9719":"inv_sword_10","9754":"inv_misc_cape_17","9817":"inv_shoulder_07","9866":"inv_chest_chain_12","9868":"inv_gauntlets_28","9870":"inv_crown_02","9871":"inv_pants_03","9901":"inv_belt_27","9999":"inv_pants_09","10019":"inv_gauntlets_18","10050":"inv_misc_bag_10_black","10051":"inv_misc_bag_10_red","10121":"inv_gauntlets_10","10139":"inv_crown_02","10147":"inv_bracer_18","10152":"inv_pants_06","10194":"inv_misc_cape_14","10312":"inv_scroll_06","10328":"inv_chest_chain_07","10380":"inv_gauntlets_32","10382":"inv_pants_03","10390":"inv_shoulder_23","10513":"inv_ammo_bullet_01","10624":"inv_weapon_bow_08","10644":"inv_scroll_03","10919":"inv_gauntlets_06","11018":"inv_misc_dust_02","11083":"inv_enchant_dustsoul","11137":"inv_enchant_dustvision","11142":"inv_gizmo_01","11143":"inv_misc_gear_01","11203":"inv_misc_note_01","11207":"inv_misc_note_01","11223":"inv_misc_note_01","11303":"inv_weapon_bow_07","11406":"inv_misc_pelt_bear_ruin_02","11407":"inv_misc_pelt_bear_ruin_05","11630":"inv_ammo_bullet_02","11733":"inv_misc_book_01","11736":"inv_misc_book_05","11968":"inv_jewelry_ring_14","11974":"inv_jewelry_ring_01","11982":"inv_jewelry_ring_13","12037":"inv_misc_food_67","12045":"inv_jewelry_necklace_06","12205":"inv_misc_food_51","12247":"inv_weapon_shortblade_04","12260":"inv_weapon_shortblade_05","12359":"inv_ingot_07","12365":"inv_misc_stonetablet_07","12419":"inv_boots_plate_03","12527":"inv_axe_13","12774":"inv_axe_05","12776":"inv_hammer_05","12820":"inv_potion_92","12992":"inv_sword_21","13020":"inv_weapon_bow_11","13023":"inv_weapon_bow_11","13043":"inv_sword_07","13044":"inv_sword_03","13052":"inv_sword_46","13074":"inv_pants_04","13422":"inv_misc_fish_11","13463":"inv_misc_herb_dreamfoil","13513":"inv_potion_48","13522":"inv_scroll_06","13754":"inv_misc_monsterhead_03","13755":"inv_misc_fish_13","13757":"inv_misc_fish_12","13758":"inv_misc_fish_06","13759":"inv_misc_fish_23","13760":"inv_misc_fish_19","13888":"inv_misc_fish_14","13889":"inv_misc_fish_20","13893":"inv_misc_monsterhead_02","13933":"inv_drink_17","13939":"inv_scroll_03","13946":"inv_scroll_03","14161":"inv_misc_cape_10","14164":"inv_belt_24","14179":"inv_misc_cape_15","14253":"inv_gauntlets_20","14322":"inv_helmet_01","14334":"inv_pants_13","14366":"inv_bracer_07","14484":"inv_scroll_06","14514":"inv_scroll_03","14554":"inv_pants_04","15076":"inv_chest_chain_15","15210":"inv_sword_04","15212":"inv_sword_46","15226":"inv_hammer_16","15234":"inv_axe_03","15237":"inv_axe_16","15241":"inv_weapon_shortblade_01","15243":"inv_weapon_shortblade_01","15244":"inv_weapon_shortblade_01","15246":"inv_weapon_shortblade_03","15252":"inv_sword_45","15253":"inv_sword_29","15255":"inv_sword_08","15256":"inv_sword_26","15258":"inv_sword_26","15261":"inv_hammer_16","15263":"inv_hammer_11","15268":"inv_axe_09","15272":"inv_axe_17","15273":"inv_axe_18","15279":"inv_wand_07","15284":"inv_weapon_bow_01","15285":"inv_weapon_bow_03","15287":"inv_weapon_bow_02","15289":"inv_weapon_bow_06","15291":"inv_weapon_bow_08","15298":"inv_shield_10","15323":"inv_weapon_rifle_01","15485":"inv_pants_06","15494":"inv_shield_14","15497":"inv_belt_29","15507":"inv_bracer_09","15508":"inv_misc_cape_14","15510":"inv_belt_15","15517":"inv_bracer_16","15765":"inv_scroll_06","15970":"inv_wand_03","15997":"inv_ammo_bullet_03","16039":"inv_sword_41","16059":"inv_shirt_orange_01","16083":"inv_misc_book_08","16084":"inv_misc_book_08","16204":"inv_enchant_dustillusion","16645":"inv_misc_note_06","16646":"inv_misc_note_06","16648":"inv_misc_note_06","16649":"inv_misc_note_06","16650":"inv_misc_note_06","16651":"inv_misc_note_06","16652":"inv_misc_note_06","16653":"inv_misc_note_06","16654":"inv_misc_note_06","16655":"inv_misc_note_06","16673":"inv_belt_16","16710":"inv_bracer_07","16740":"inv_gauntlets_18","16743":"inv_misc_bandage_06","16744":"inv_potion_64","16746":"inv_scroll_06","16747":"inv_gizmo_03","16748":"inv_fabric_wool_01","16764":"inv_letter_12","16765":"inv_letter_12","16889":"inv_staff_20","16975":"inv_belt_02","17056":"inv_feather_04","17682":"inv_misc_book_11","18046":"inv_scroll_03","18332":"inv_misc_book_02","18653":"inv_scroll_06","18660":"inv_misc_enggizmos_08","18742":"inv_shoulder_14","20709":"inv_drink_08","21153":"inv_misc_fish_21","21547":"inv_scroll_06","22243":"inv_misc_bag_09_black","208800":"inv_misc_book_12","209846":"inv_scroll_09","209847":"inv_misc_toy_05","211527":"inv_misc_bag_bigbagofenchantments","211780":"inv_scroll_11","211786":"inv_scroll_11","211854":"inv_scroll_11","215374":"inv_sword_20","215375":"inv_staff_38","216619":"inv_misc_food_pinenut","217716":"inv_potion_19","221498":"inv_box_02","246948":"inv_potion_92","247754":"inv_potion_106","247789":"inv_weapon_shortblade_09","248682":"inv_crate_07","248684":"inv_crate_07","248685":"inv_crate_07","248687":"inv_crate_07","248689":"inv_crate_07","248694":"inv_crate_07","249427":"item_pristinehide","250069":"inv_misc_food_meat_cooked_06","250182":"inv_scroll_03","250363":"inv_scroll_03","252030":"inv_misc_food_100_hardcheese","252557":"inv_bracer_23b","252606":"inv_pants_mail_36","252671":"inv_misc_wolffoot_brown","252771":"inv_scroll_06","252772":"inv_scroll_06","252793":"inv_scroll_06","252817":"inv_scroll_06","252870":"inv_scroll_06","252914":"inv_scroll_06","252919":"inv_scroll_06","253912":"inv_scroll_03","253982":"inv_scroll_03","254018":"inv_scroll_03","254035":"inv_misc_bag_01","254038":"inv_scroll_03","254096":"inv_scroll_03","254123":"inv_bracer_13","255007":"inv_10_engineering_manufacturedparts_spring_uprez","255730":"inv_misc_book_03","268801":"inv_potion_19","269716":"inv_weapon_shortblade_05","270011":"inv_pants_06","273096":"inv_garrison_blueprints3","276888":"inv_weapon_shortblade_01","279391":"inv_misc_bandana_01","281268":"inv_jewelry_ring_06","281284":"inv_chest_wolf","281660":"ability_upgrademoonglaive","283255":"inv_sword_24","284050":"inv_weapon_bow_05","284323":"inv_gauntlets_16","286259":"inv_misc_coin_12","286269":"inv_enchanting_wod_crystalshard4","286540":"inv_sword_20","286977":"inv_sword_14","287034":"inv_weapon_shortblade_25","287045":"inv_axe_1h_raidbarrowc60_d_01"};
  // Los iconos de WoW: la app los pide a arky-icon://; aquí, al CDN de Blizzard.
  const fix = (img) => {
    const src = img.getAttribute('src') || '';
    if (!src.startsWith('arky-icon://icon/')) return;
    const [size, name] = src.slice(17).split('/');
    img.src = 'https://render.worldofwarcraft.com/us/icons/' + (size === '18' ? 18 : 56) + '/' + name + '.jpg';
  };
  new MutationObserver((ms) =>
    ms.forEach((m) => {
      if (m.type === 'attributes') fix(m.target);
      m.addedNodes.forEach((n) => {
        if (n.nodeType !== 1) return;
        if (n.tagName === 'IMG') fix(n);
        n.querySelectorAll?.('img').forEach(fix);
      });
    }),
  ).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
})();

// Puente falso para ver la interfaz real de Arky AI en un navegador (sin Electron).
// Lo pega make-boot.cjs en out/appbuild/boot.js, después de poner window.__CTX, __ICONS, __LANG, __PANEL…
(() => {
  const LANG = window.__LANG || 'es';
  const SKIN = window.__SKIN || 'moderno';
  const MASCOT = window.__MASCOT || 'boton';
  const PANEL = window.__PANEL ?? 'huellas';
  const noop = () => () => {};
  const settings = {
    authMode: 'chatgpt', planModel: 'gpt-5', baseUrl: '', model: '', groqModel: 'openai/gpt-oss-120b',
    hotkey: 'Alt+Q', hideOnBlur: false, sidebarOpen: true, rightPanel: PANEL, webSearch: true, language: LANG,
    opacity: 100, bubble: true, bubbleAlways: false, reduceMotion: false, skin: SKIN, mascot: MASCOT,
    mascotStyle: 'auto', gameTextures: false, trustedSites: ['wowhead.com'], reasoningEffort: 'medium',
    effortSupport: ['low', 'medium', 'high'], onboarded: true, canOpenAtLogin: true, openAtLogin: true,
    profile: { name: '', gameVersion: '', className: '', race: '', faction: '', level: '', zone: '' },
    hasKey: false, keyHint: '', hasGroqKey: false, groqKeyHint: '',
    account: { signedIn: true, email: 'demo@example.com', name: 'Demo', planUsage: true, signingIn: false },
    ready: true, hotkeyActive: true,
  };
  // El personaje que se ve (window.__CHAR, de char= en el hash); la cabecera cambia a otro con selectCharacter.
  const CTXS = window.__CTXS || {};
  let state = {
    summary: CTXS[window.__CHAR] || window.__CTX,
    addon: { wowFound: true, installedVersion: '0.2.19', bundledVersion: '0.2.19' },
    wowPath: 'C:\\Games\\World of Warcraft\\_forever_',
    useGameContext: true,
  };
  const contextListeners = new Set();
  // Cambia de personaje como si lo eligieras en la cabecera (la demo lo usa al abrir el repaso desde la página)
  window.__setChar = (key) => {
    if (!CTXS[key]) return state;
    state = { ...state, summary: CTXS[key] };
    contextListeners.forEach((cb) => cb(state));
    return state;
  };
  window.__currentCtx = () => state.summary;
  const mem = [
    { id: 'm1', text: 'Quiere llegar a 60 con Minería y Desuello', source: 'ai', createdAt: Date.now() - 864e5 },
  ];
  window.arky = {
    getSettings: async () => ({ ...settings }),
    saveSettings: async (p) => ({ settings: { ...Object.assign(settings, p) }, warnings: [] }),
    onSettings: noop,
    listModels: async () => ({ ok: true, models: [{ id: 'gpt-5', label: 'GPT-5' }] }),
    getContext: async () => state,
    refreshContext: async () => state,
    selectCharacter: async (key) => window.__setChar(key || window.__CTX.charKey),
    installAddon: async () => ({ ok: true }),
    pickWowFolder: async () => ({ ok: false, canceled: true, state }),
    detectWow: async () => state,
    isWowRunning: async () => true,
    checkAddons: async () => [
      { id: 'questie', installed: true, options: [{ title: 'QuestieDB', url: '#', installed: true }] },
      { id: 'auctionator', installed: true, options: [{ title: 'Auctionator', url: '#', installed: true }] },
      { id: 'waypoints', installed: true, options: [{ title: 'TomTom', url: '#', installed: true }] },
      { id: 'openmap', installed: true, options: [{ title: 'OpenMap', url: '#', installed: true }] },
      { id: 'spy', installed: true, options: [{ title: 'Spy', url: '#', installed: true }] },
    ],
    openMapInfo: async () => fetch("/arkyinfo").then((r) => r.json()),
    onContext: (cb) => {
      contextListeners.add(cb);
      return () => contextListeners.delete(cb);
    },
    signIn: async () => ({ ok: true, settings }),
    signOut: async () => ({ ok: true, settings }),
    sendChat: async () => new Promise(() => {}),
    abortChat: () => {},
    onChunk: noop,
    onShown: noop,
    onHotkey: noop,
    hide: () => {},
    isMaximized: async () => true,
    toggleMaximize: async () => true,
    openLinkBeside: async () => true,
    onMaximized: noop,
    onZoom: noop,
    // El Mercado lo pone demo-market.js (va después); sin él, sin datos.
    marketOverview: async () => ({ available: false }),
    marketQuery: async () => ({ total: 0, page: 1, pages: 1, rows: [] }),
    marketRows: async () => [],
    marketItem: async () => null,
    marketMine: async () => null,
    setSidebar: async (open) => ({ ...Object.assign(settings, { sidebarOpen: open }) }),
    setRightPanel: async (p) => ({ ...Object.assign(settings, { rightPanel: p }) }),
    getItemIcons: async (ids) => Object.fromEntries(ids.map((id) => [id, (window.__ICONS || {})[id] || null])),
    getItemTooltip: async () => null,
    memoryList: async () => mem,
    memoryAdd: async () => mem,
    memoryUpdate: async () => mem,
    memoryRemove: async () => mem,
    memoryClear: async () => [],
    onMemory: noop,
    copyWay: async () => true,
    captureWow: async () => ({ ok: false, canceled: true }),
    pickImage: async () => ({ ok: false, canceled: true }),
    imageFromData: async () => ({ ok: false }),
    getImage: async () => null,
    onStatus: noop,
    videoMinimize: async () => true,
    videoCloseMini: async () => {},
    videoRestoreMini: async () => {},
    videoMiniSlot: async () => null,
    onVideoMini: noop,
    onVideoRestore: noop,
  };
  localStorage.setItem('arky.skin', SKIN);
  // Las monedas del juego (tex/coin-*.png, que copia make-boot.cjs): la app las pone con data-gametex cuando están
  // las texturas del juego. Aquí solo están esas tres, así que el tema «Juego» no se ofrece (gameTextures sigue en
  // false) y el atributo se vuelve a poner si la app lo quita al arrancar.
  if (window.__GAMETEX) {
    const html = document.documentElement;
    html.setAttribute('data-gametex', '');
    new MutationObserver(() => html.hasAttribute('data-gametex') || html.setAttribute('data-gametex', '')).observe(html, {
      attributes: true,
      attributeFilter: ['data-gametex'],
    });
  }
  // La lista de chats abierta (como en las vistas y la demo); chats=0 en el hash la deja cerrada
  const CHATS_OPEN = new URLSearchParams(location.hash.slice(1)).get('chats') !== '0';
  localStorage.setItem(window.__CHATS_KEY || 'arky.chatsOpen', CHATS_OPEN ? '1' : '0');
})();

// El motor del Mercado de la app (app/electron/market.cjs), copiado por make-boot.cjs
window.__arkyRequire = (() => {
const defs = {
  './auction.cjs': function (module, exports, require) {
// Precios de la subasta que el addon saca de Auctionator (ArkyDB.auction[reino]).
// A la IA le llegan los de lo que lleva en las bolsas (siempre) y los de los objetos que nombre en la
// pregunta; la lista entera (miles de objetos) no se manda nunca.

const DAY_MS = 86400000;

/** Cobre en el formato del juego en español: "1o 20p 5c". */
function money(copper) {
  const c = Number(copper) || 0;
  const g = Math.floor(c / 10000);
  const s = Math.floor((c % 10000) / 100);
  const b = c % 100;
  return [g ? `${g}o` : '', s ? `${s}p` : '', b || (!g && !s) ? `${b}c` : ''].filter(Boolean).join(' ');
}

/** Minúsculas, sin tildes ni signos: para comparar nombres con lo que escribe el jugador. */
function fold(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

// Palabras que no identifican un objeto (de la pregunta o del nombre). "Oro", "plata" y "cobre" no van:
// también son menas y barras.
const STOPWORDS = new Set(
  (
    'de del la las el los lo un una unos unas y o u en por para con sin que cual cuales cuanto cuanta cuantos ' +
    'cuantas como donde mi mis tu tus su sus me te se le les al es son esta este estos estas eso esa ese hay ' +
    'muy mas menos ya si no tengo tiene puedo puede quiero vale valen cuesta cuestan precio precios subasta ' +
    'subastas casa venta vender vendo comprar compro objeto objetos cosa cosas item items ' +
    'the of a an and or in on for to with how much many what is are my your worth price prices auction house ' +
    'sell buy cost costs'
  ).split(/\s+/),
);

const tokens = (folded) => [...new Set(folded.split(' ').filter((w) => w.length >= 3 && !STOPWORDS.has(w)))];

// "pociones" encaja con "poción", "telas" con "tela", "cobres" con "cobre" (plurales y poco más).
function sameWord(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 2) return false;
  return a.startsWith(b) || b.startsWith(a);
}

/**
 * Prepara lo que exportó el addon para buscar en ello. null si no hay datos.
 * @param {object} raw  ArkyDB.auction[reino]
 * @param {string} realm
 */
function normalizeAuction(raw, realm = '') {
  if (!raw || typeof raw !== 'object') return null;
  const list = Array.isArray(raw.items) ? raw.items : raw.items && typeof raw.items === 'object' ? Object.values(raw.items) : [];
  const day0 = Number(raw.day0) || 0;
  const items = [];
  for (const it of list) {
    if (!it || typeof it.name !== 'string' || !it.name || !(Number(it.price) > 0)) continue;
    const day = it.day != null ? Number(it.day) : null;
    const folded = fold(it.name);
    items.push({
      id: it.id != null ? Number(it.id) : null,
      key: typeof it.key === 'string' ? it.key : '',
      name: it.name,
      ilvl: Number(it.ilvl) || 0,
      price: Number(it.price),
      qty: Number(it.qty) || 0,
      // Día del precio (medianoche local de ese día) en ms; null si no se sabe.
      seenAt: day0 && day != null && Number.isFinite(day) ? (day0 + day * 86400) * 1000 : null,
      folded,
      words: tokens(folded),
    });
  }
  // Precio de cada objeto normal por su ID (las variantes con sufijo no: su ID es el del objeto base).
  const byId = new Map();
  for (const it of items) if (it.id != null && !it.key) byId.set(it.id, it);
  const newestAt = items.reduce((m, it) => (it.seenAt && it.seenAt > m ? it.seenAt : m), 0) || null;
  return {
    realm,
    addon: typeof raw.addon === 'string' ? raw.addon : 'Auctionator',
    exportedAt: Number(raw.updated) ? Number(raw.updated) * 1000 : null,
    newestAt,
    unnamed: Number(raw.unnamed) || 0,
    items,
    byId,
  };
}

/** Días desde que se vio un precio (0 = hoy), o null si no se sabe. */
function daysAgo(seenAt, now = Date.now()) {
  if (!seenAt) return null;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - seenAt) / DAY_MS));
}

function agoText(days) {
  if (days == null) return '';
  if (days === 0) return 'hoy';
  if (days === 1) return 'ayer';
  return `hace ${days} días`;
}

/**
 * Objetos de la subasta que nombra la pregunta, del que más encaja al que menos.
 * Vale el nombre entero ("tela de lino") o al menos la mitad de sus palabras ("lino", "pociones de curación").
 */
function findItems(auction, question, limit = 25) {
  if (!auction || !auction.items.length) return [];
  const q = fold(question);
  if (!q) return [];
  const padded = ` ${q} `;
  const qWords = tokens(q);
  const scored = [];
  for (const it of auction.items) {
    let score = 0;
    if (it.folded.length >= 4 && padded.includes(` ${it.folded} `)) {
      score = 1000 + it.words.length;
    } else if (it.words.length && qWords.length) {
      const matched = it.words.filter((w) => qWords.some((qw) => sameWord(qw, w))).length;
      if (matched && matched * 2 >= it.words.length) {
        score = matched * 10 + (matched === it.words.length ? 5 : 0) - (it.words.length - matched);
      }
    }
    if (score) scored.push({ it, score });
  }
  scored.sort(
    (a, b) => b.score - a.score || (b.it.seenAt || 0) - (a.it.seenAt || 0) || b.it.qty - a.it.qty || a.it.name.localeCompare(b.it.name),
  );
  return scored.slice(0, limit).map((s) => s.it);
}

/** Lo más caro del último día con escaneo (para "¿qué es lo que más vale?" o "¿qué farmeo para sacar oro?"). */
function topItems(auction, limit = 15) {
  if (!auction || !auction.items.length) return [];
  const latest = auction.newestAt;
  return auction.items
    .filter((it) => !latest || it.seenAt === latest)
    .sort((a, b) => b.price - a.price)
    .slice(0, limit);
}

function itemLine(it, now) {
  const ago = agoText(daysAgo(it.seenAt, now));
  const extra = [ago ? `visto ${ago}` : '', it.qty ? `${it.qty} a la venta` : ''].filter(Boolean).join(', ');
  const name = it.ilvl ? `${it.name} (nivel de objeto ${it.ilvl})` : it.name;
  return `- ${name}: ${money(it.price)}${extra ? ` (${extra})` : ''}`;
}

// La casa de subastas se queda un 5% de lo que vendes.
const AH_CUT = 0.05;
// Con menos de 1 de plata de diferencia (con la pila entera) no compensa ir a la subasta.
const MIN_GAIN = 100;
// Un precio de hace más días se avisa: puede haber cambiado.
const STALE_DAYS = 7;

/**
 * Cuánto más se saca vendiendo la pila en la subasta que en la tienda (cobre, ya sin el 5% de la subasta),
 * o 0 si no compensa: sin precio, ligado, de misión, menos del doble que en la tienda o menos de 1 de plata.
 * @param {{ ah?: number, vendor?: number, count?: number, bound?: boolean, classID?: number, classId?: number }} item
 */
function auctionGain(item) {
  const ah = Number(item.ah) || 0;
  if (!ah || item.bound || Number(item.classID ?? item.classId) === 12) return 0;
  const net = Math.floor(ah * (1 - AH_CUT));
  const vendor = Number(item.vendor) || 0;
  if (net < vendor * 2) return 0;
  const gain = (net - vendor) * (Number(item.count) || 1);
  return gain >= MIN_GAIN ? gain : 0;
}

/** Precio de la subasta de un objeto de las bolsas o del equipo: el del addon o, si no trae, el de la lista. */
function priceOf(item, auction) {
  if (Number(item.ah) > 0) return { price: Number(item.ah), days: item.ahDays != null ? Number(item.ahDays) : null };
  const found = auction && item.id != null ? auction.byId.get(Number(item.id)) : null;
  return found ? { price: found.price, days: daysAgo(found.seenAt) } : null;
}

// Preguntas sobre dinero o la subasta: entonces va también lo más caro, aunque no nombre ningún objeto.
const AUCTION_TOPIC =
  /subasta|\bah\b|auction|precio|\bvalen?\b|\bcuestan?\b|vend[eoiaá]|compr[aoeá]|dinero|\boro\b|rentable|farme|\bcar[oa]s?\b|barat|\bsell|\bbuy|price|worth|\bgold\b|money/i;

/**
 * Texto de la subasta para la IA ('' si no viene al caso).
 * @param {ReturnType<typeof normalizeAuction>} auction
 * @param {string} question
 */
function auctionContextText(auction, question = '', now = Date.now()) {
  if (!auction) return '';
  const topic = AUCTION_TOPIC.test(question);
  const found = findItems(auction, question);
  if (!topic && !found.length) return '';

  const out = [];
  const last = daysAgo(auction.newestAt, now);
  out.push(
    `Subasta: precios de ${auction.addon}${auction.realm ? ` (reino «${auction.realm}»)` : ''}, ${auction.items.length} objetos con precio${last != null ? `; el último escaneo fue ${agoText(last)}` : ''}. ` +
      'Cada precio es por unidad: el más bajo que vio Auctionator la última vez que encontró ese objeto en la subasta, así que puede haber cambiado. ' +
      'Aquí solo van los objetos que encajan con la pregunta: si pregunta por uno que no aparece, no inventes su precio; dile que Auctionator no lo tiene y que lo busque en la casa de subastas para que quede apuntado.',
  );
  if (!auction.items.length) {
    out.push('(Auctionator todavía no tiene ningún precio: el jugador tiene que escanear en la casa de subastas, con el botón de escaneo completo de Auctionator, y luego hacer /arky sync.)');
    return out.join('\n');
  }
  if (found.length) out.push(`Objetos de la pregunta:\n${found.map((it) => itemLine(it, now)).join('\n')}`);
  if (topic && found.length < 5) {
    const top = topItems(auction).filter((it) => !found.includes(it));
    if (top.length) out.push(`Lo más caro del último escaneo:\n${top.map((it) => itemLine(it, now)).join('\n')}`);
  }
  return out.join('\n');
}

/** Sin Auctionator: si pregunta por precios, que la IA sepa por qué no los tiene. */
function noAuctionText(question = '') {
  if (!AUCTION_TOPIC.test(question)) return '';
  return 'Subasta: no tienes precios de la subasta porque el jugador no tiene activo el addon Auctionator. Si pregunta cuánto vale algo, dale una idea general si la sabes, sin inventar cifras, y sugiérele instalar Auctionator (CurseForge) y escanear en la casa de subastas: Arky AI leerá los precios y los tendrás aquí.';
}

module.exports = {
  money,
  fold,
  normalizeAuction,
  findItems,
  topItems,
  priceOf,
  auctionGain,
  STALE_DAYS,
  daysAgo,
  agoText,
  auctionContextText,
  noAuctionText,
  AUCTION_TOPIC,
};

  },
  './lua-sv.cjs': function (module, exports, require) {
// Lector del formato SavedVariables de WoW (tablas Lua escritas por el juego).
// Solo entiende datos (tablas, cadenas, números, booleanos, nil); nunca ejecuta código.

class LuaParseError extends Error {}

function parseSavedVariables(text) {
  let i = 0;
  let byteEscapes = false;
  const n = text.length;

  const fail = (msg) => {
    throw new LuaParseError(`${msg} (posición ${i})`);
  };

  function skip() {
    while (i < n) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === '﻿') {
        i++;
      } else if (c === '-' && text[i + 1] === '-') {
        // comentario: -- [1]  o  --[[ ... ]]
        if (text[i + 2] === '[' && text[i + 3] === '[') {
          const end = text.indexOf(']]', i + 4);
          i = end < 0 ? n : end + 2;
        } else {
          while (i < n && text[i] !== '\n') i++;
        }
      } else {
        break;
      }
    }
  }

  function parseString() {
    const quote = text[i++];
    let out = '';
    while (i < n) {
      const c = text[i++];
      if (c === quote) return out;
      if (c === '\\') {
        const e = text[i++];
        switch (e) {
          case 'n': out += '\n'; break;
          case 't': out += '\t'; break;
          case 'r': out += '\r'; break;
          case 'a': out += '\x07'; break;
          case 'b': out += '\b'; break;
          case 'f': out += '\f'; break;
          case 'v': out += '\v'; break;
          case '\\': out += '\\'; break;
          case '"': out += '"'; break;
          case "'": out += "'"; break;
          case '\n': out += '\n'; break;
          default:
            if (e >= '0' && e <= '9') {
              // \ddd: byte decimal. Se juntan los bytes y se decodifica como UTF-8 al final.
              let digits = e;
              while (digits.length < 3 && text[i] >= '0' && text[i] <= '9') digits += text[i++];
              if (Number(digits) >= 0x80) byteEscapes = true;
              out += String.fromCharCode(Number(digits));
            } else {
              out += e;
            }
        }
      } else {
        out += c;
      }
    }
    return fail('cadena sin cerrar');
  }

  // Las secuencias \ddd representan bytes: si forman UTF-8 válido se recomponen.
  function fixBytes(s) {
    if (!/[\x80-\xff]/.test(s)) return s;
    const bytes = [];
    for (const ch of s) {
      const code = ch.codePointAt(0);
      if (code <= 0xff) bytes.push(code);
      else bytes.push(...Buffer.from(ch, 'utf8'));
    }
    const decoded = Buffer.from(bytes).toString('utf8');
    return decoded.includes('�') ? s : decoded;
  }

  function parseNumber() {
    const m = /^-?(0[xX][0-9a-fA-F]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?|inf|nan)/.exec(text.slice(i, i + 64));
    if (!m) fail('número no válido');
    i += m[0].length;
    const v = m[0];
    if (/inf/.test(v)) return v.startsWith('-') ? -Infinity : Infinity;
    if (/nan/.test(v)) return NaN;
    return Number(v);
  }

  function parseIdent() {
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i, i + 256));
    if (!m) fail('se esperaba un nombre');
    i += m[0].length;
    return m[0];
  }

  function parseValue() {
    skip();
    const c = text[i];
    if (c === '{') return parseTable();
    if (c === '"' || c === "'") {
      byteEscapes = false;
      const s = parseString();
      return byteEscapes ? fixBytes(s) : s;
    }
    if (c === '-' || c === '.' || (c >= '0' && c <= '9')) return parseNumber();
    const word = parseIdent();
    if (word === 'true') return true;
    if (word === 'false') return false;
    if (word === 'nil') return null;
    return fail(`valor inesperado "${word}"`);
  }

  function parseTable() {
    i++; // {
    const map = new Map();
    let nextIndex = 1;
    for (;;) {
      skip();
      if (text[i] === '}') {
        i++;
        break;
      }
      let key;
      if (text[i] === '[') {
        i++;
        key = parseValue();
        skip();
        if (text[i] !== ']') fail('se esperaba ]');
        i++;
        skip();
        if (text[i] !== '=') fail('se esperaba =');
        i++;
        map.set(key, parseValue());
      } else {
        // clave con nombre (a = 1) o valor de lista implícito
        const save = i;
        if (/[A-Za-z_]/.test(text[i] || '')) {
          const ident = parseIdent();
          skip();
          if (text[i] === '=') {
            i++;
            map.set(ident, parseValue());
          } else {
            i = save;
            map.set(nextIndex++, parseValue());
          }
        } else {
          map.set(nextIndex++, parseValue());
        }
      }
      skip();
      if (text[i] === ',' || text[i] === ';') i++;
    }
    return toJs(map);
  }

  // Tabla con claves 1..n consecutivas → array; si no, objeto. Una tabla vacía → array vacío
  // (en Lua no se distingue; así las listas vacías se pueden recorrer sin comprobaciones).
  function toJs(map) {
    const keys = [...map.keys()];
    if (keys.length === 0) return [];
    const isArray =
      keys.length > 0 && keys.every((k) => typeof k === 'number') && keys.every((k, idx) => map.has(idx + 1) && k >= 1);
    if (isArray) {
      const arr = [];
      for (let k = 1; k <= keys.length; k++) arr.push(map.get(k));
      return arr;
    }
    const obj = {};
    for (const [k, v] of map) obj[String(k)] = v;
    return obj;
  }

  const globals = {};
  for (;;) {
    skip();
    if (i >= n) break;
    const name = parseIdent();
    skip();
    if (text[i] !== '=') fail('se esperaba = tras el nombre de la variable');
    i++;
    globals[name] = parseValue();
  }
  return globals;
}

module.exports = { parseSavedVariables, LuaParseError };

  },
  './wow-icons.cjs': function (module, exports, require) {
// Iconos oficiales de WoW servidos por el CDN de Blizzard (el mismo que usa la Armería):
// https://render.worldofwarcraft.com/us/icons/56/<nombre>.jpg
// Aquí solo se decide QUÉ icono corresponde; la interfaz construye la URL.

const ICON_SIZES = [18, 36, 56];

function iconUrl(name, size = 56) {
  const s = ICON_SIZES.includes(size) ? size : 56;
  return `https://render.worldofwarcraft.com/us/icons/${s}/${name}.jpg`;
}

const normalize = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

function classIcon(classFile) {
  return classFile ? `classicon_${String(classFile).toLowerCase()}` : null;
}

// raceFile del juego → nombre usado en los iconos "achievement_character_<raza>_<sexo>".
const RACE_PORTRAITS = {
  Human: 'human',
  Dwarf: 'dwarf',
  Gnome: 'gnome',
  NightElf: 'nightelf',
  Orc: 'orc',
  Troll: 'troll',
  Tauren: 'tauren',
  Scourge: 'undead',
  Undead: 'undead',
  BloodElf: 'bloodelf',
  Draenei: 'draenei',
};

/** sex: 2 = masculino, 3 = femenino (UnitSex). */
function racePortrait(raceFile, sex) {
  const race = RACE_PORTRAITS[raceFile];
  if (!race) return null;
  return `achievement_character_${race}_${sex === 3 ? 'female' : 'male'}`;
}

// Nombre de la profesión (español de España/México e inglés) → icono.
const PROFESSIONS = [
  { icon: 'trade_alchemy', names: ['alquimia', 'alchemy'] },
  { icon: 'trade_blacksmithing', names: ['herreria', 'blacksmithing'] },
  { icon: 'trade_engraving', names: ['encantamiento', 'enchanting'] },
  { icon: 'trade_engineering', names: ['ingenieria', 'engineering'] },
  { icon: 'trade_herbalism', names: ['herboristeria', 'herbalism', 'botanica'] },
  { icon: 'trade_leatherworking', names: ['peleteria', 'marroquineria', 'leatherworking'] },
  { icon: 'trade_mining', names: ['mineria', 'mining'] },
  { icon: 'inv_misc_pelt_wolf_01', names: ['desuello', 'desollar', 'skinning'] },
  { icon: 'trade_tailoring', names: ['sastreria', 'tailoring'] },
  { icon: 'inv_misc_gem_01', names: ['joyeria', 'jewelcrafting'] },
  { icon: 'inv_inscription_tradeskill01', names: ['inscripcion', 'inscription'] },
  { icon: 'inv_misc_food_15', names: ['cocina', 'cooking'] },
  { icon: 'spell_holy_sealofsacrifice', names: ['primeros auxilios', 'first aid'] },
  { icon: 'trade_fishing', names: ['pesca', 'fishing'] },
  { icon: 'trade_archaeology', names: ['arqueologia', 'archaeology'] },
];

const PROFESSION_BY_NAME = new Map(PROFESSIONS.flatMap((p) => p.names.map((n) => [n, p.icon])));

function professionIcon(name) {
  return PROFESSION_BY_NAME.get(normalize(name)) || null;
}

module.exports = { iconUrl, classIcon, racePortrait, professionIcon };

  },
  './market.cjs': function (module, exports, require) {
// Mercado: la casa de subastas entera, leída del archivo de Auctionator (WTF\Account\<cuenta>\SavedVariables\
// Auctionator.lua), con lo que el addon guarda de cada objeto (nombre, clase, ranura, niveles, tienda: addon 0.2.18).
//
// Auctionator guarda, por reino, cada objeto con precio: m (lo más barato del último escaneo, en cobre) y, por día
// (días desde su SCAN_DAY_0), h (lo más caro de lo más barato que vio ese día), l (lo más barato) y a (cuántos había a
// la venta). Sus claves: "123" (objeto), "gr:123:7" (variante con sufijo, «… del oso», WoW Forever), "g:123:250"
// (por nivel de objeto, otras versiones) y "p:…" (mascotas, que no se usan). Lo guarda en CBOR (el formato del juego,
// C_EncodingUtil), en trozos de 5000 objetos: una lista de cadenas con ["serialized"] = true. Las versiones antiguas
// lo guardan como tabla normal; las dos valen.
//
// Todo se busca y se ordena aquí: la interfaz pide una página (25 filas) cada vez.
const fs = require('node:fs');
const path = require('node:path');
const { parseSavedVariables } = require('./lua-sv.cjs');
const auctionData = require('./auction.cjs');

const DAY_MS = 86400000;
const PAGE = 25;
const HIST_DAYS = 21; // lo que guarda Auctionator por defecto (y lo que se dibuja en la lista)
const MOVER_MIN_QTY = 20; // en «lo que más ha cambiado» solo cuenta lo que tiene movimiento
const MOVER_MAX_RATIO = 3; // y como mucho el triple o la tercera parte (más es un anuncio suelto, no el precio)
const CUT = 0.05; // comisión de la subasta

// ---------- CBOR ----------

/** Lee un valor CBOR (RFC 8949) de buf desde pos: { value, end }. Las cadenas salen en latin1 (bytes tal cual). */
function readCbor(buf, pos = 0) {
  let p = pos;
  const len = (ai) => {
    if (ai < 24) return ai;
    if (ai === 24) return buf[p++];
    if (ai === 25) return (p += 2), buf.readUInt16BE(p - 2);
    if (ai === 26) return (p += 4), buf.readUInt32BE(p - 4);
    if (ai === 27) return (p += 8), Number(buf.readBigUInt64BE(p - 8));
    throw new Error(`CBOR: longitud indefinida en ${p}`);
  };
  const half = (h) => {
    const exp = (h >> 10) & 0x1f;
    const mant = h & 0x3ff;
    const v = exp === 0 ? mant * 2 ** -24 : exp === 31 ? (mant ? NaN : Infinity) : (mant + 1024) * 2 ** (exp - 25);
    return h & 0x8000 ? -v : v;
  };
  function value() {
    if (p >= buf.length) throw new Error('CBOR cortado');
    const ib = buf[p++];
    const mt = ib >> 5;
    const ai = ib & 31;
    switch (mt) {
      case 0:
        return len(ai);
      case 1:
        return -1 - len(ai);
      case 2:
      case 3: {
        const n = len(ai);
        if (p + n > buf.length) throw new Error('CBOR cortado');
        const s = buf.toString(mt === 3 ? 'utf8' : 'latin1', p, p + n);
        p += n;
        return s;
      }
      case 4: {
        const n = len(ai);
        const a = new Array(n);
        for (let k = 0; k < n; k++) a[k] = value();
        return a;
      }
      case 5: {
        const n = len(ai);
        const o = {};
        for (let k = 0; k < n; k++) {
          const key = value();
          o[key] = value();
        }
        return o;
      }
      case 6:
        len(ai); // etiqueta: se ignora
        return value();
      default: {
        if (ai === 20) return false;
        if (ai === 21) return true;
        if (ai === 22 || ai === 23) return null;
        if (ai === 25) return (p += 2), half(buf.readUInt16BE(p - 2));
        if (ai === 26) return (p += 4), buf.readFloatBE(p - 4);
        if (ai === 27) return (p += 8), buf.readDoubleBE(p - 8);
        throw new Error(`CBOR: valor simple ${ai}`);
      }
    }
  }
  const v = value();
  return { value: v, end: p };
}

// ---------- Archivo de Auctionator ----------

const ESC = { n: 10, r: 13, t: 9, a: 7, b: 8, f: 12, v: 11, '\\': 92, '"': 34, "'": 39, '\n': 10 };

/** La cadena de Lua que empieza en buf[i] (unas comillas), en bytes: [Buffer, posición siguiente]. */
function luaStringAt(buf, i) {
  const out = Buffer.allocUnsafe(buf.length - i);
  let o = 0;
  i++;
  while (i < buf.length) {
    const c = buf[i];
    if (c === 34) return [out.subarray(0, o), i + 1];
    if (c === 92) {
      const n = buf[i + 1];
      if (n >= 48 && n <= 57) {
        let j = i + 1;
        let d = 0;
        for (let k = 0; k < 3 && buf[j] >= 48 && buf[j] <= 57; k++) d = d * 10 + (buf[j++] - 48);
        out[o++] = d;
        i = j;
        continue;
      }
      const e = ESC[String.fromCharCode(n)];
      if (e == null) throw new Error(`escape \\${String.fromCharCode(n)}`);
      out[o++] = e;
      i += 2;
      continue;
    }
    out[o++] = c;
    i++;
  }
  throw new Error('cadena sin cerrar');
}

const luaQuote = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/**
 * Los precios de un reino del archivo de Auctionator: { precios: { clave: { m, h, l, a } }, scanAt } o null si no
 * está ese reino. scanAt: cuándo fue el último escaneo completo (ms), si Auctionator lo apunta.
 */
function readAuctionator(file, realm) {
  const buf = fs.readFileSync(file);
  const scanTag = buf.indexOf('["TimeOfLastBrowseScan"]', 0, 'latin1');
  const scanMatch = scanTag >= 0 ? /^\["TimeOfLastBrowseScan"\]\s*=\s*(\d+)/.exec(buf.toString('latin1', scanTag, scanTag + 64)) : null;
  const scanAt = scanMatch ? Number(scanMatch[1]) * 1000 : null;
  const start = buf.indexOf('AUCTIONATOR_PRICE_DATABASE = {', 0, 'latin1');
  if (start < 0) return null;
  const tag = Buffer.from(`[${luaQuote(realm)}] = {`, 'latin1');
  const at = buf.indexOf(tag, start);
  if (at < 0) return null;
  let i = at + tag.length;
  const skipSpace = () => {
    while (i < buf.length && (buf[i] === 32 || buf[i] === 9 || buf[i] === 10 || buf[i] === 13 || buf[i] === 44)) i++;
  };
  skipSpace();
  if (buf[i] === 34) {
    // Guardado en CBOR: una lista de trozos, cada uno su propia tabla.
    const prices = {};
    while (buf[i] === 34) {
      const [chunk, next] = luaStringAt(buf, i);
      i = next;
      skipSpace();
      const { value } = readCbor(chunk);
      if (value && typeof value === 'object' && !Array.isArray(value)) Object.assign(prices, value);
    }
    return { prices, scanAt };
  }
  // Tabla normal (Auctionator antiguo): el archivo entero con el lector de SavedVariables.
  const vars = parseSavedVariables(buf.toString('latin1'));
  const table = vars.AUCTIONATOR_PRICE_DATABASE && vars.AUCTIONATOR_PRICE_DATABASE[realm];
  return table && typeof table === 'object' ? { prices: table, scanAt } : null;
}

// ---------- Lo que guarda el addon de cada objeto ----------

const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/** ArkyDB.auction[reino].info: id -> { name, q, c, s, slot, ilvl, req, vendor, icon }. */
function parseInfo(meta) {
  const out = new Map();
  const info = meta && typeof meta.info === 'object' && meta.info ? meta.info : {};
  for (const [id, line] of Object.entries(info)) {
    if (typeof line !== 'string') continue;
    const f = line.split('\t');
    out.set(Number(id), {
      name: f[0] || '',
      q: num(f[1]),
      c: num(f[2]),
      s: num(f[3]),
      slot: f[4] || '',
      ilvl: num(f[5]),
      req: num(f[6]),
      vendor: num(f[7]),
      icon: num(f[8]),
    });
  }
  // Addon 0.2.17 o anterior: solo los nombres de su lista de precios.
  const items = meta && meta.items ? (Array.isArray(meta.items) ? meta.items : Object.values(meta.items)) : [];
  const names = new Map();
  for (const it of items) {
    if (it && typeof it.name === 'string' && it.name) names.set(it.key || String(it.id), it.name);
  }
  return { info: out, names };
}

const asMap = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** "123" -> { id }, "gr:123:7" -> { id, suffix }, "g:123:250" -> { id, ilvl }; null para lo demás. */
function parseKey(key) {
  let m = /^(\d+)$/.exec(key);
  if (m) return { id: Number(m[1]) };
  m = /^gr:(\d+):(\d+)$/.exec(key);
  if (m) return { id: Number(m[1]), suffix: Number(m[2]) };
  m = /^g:(\d+):(\d+)$/.exec(key);
  if (m) return { id: Number(m[1]), ilvl: Number(m[2]) };
  return null;
}

const fold = auctionData.fold;

// Orden de las categorías (clases de objeto del juego): primero lo que más se mira.
const CLASS_ORDER = [4, 2, 0, 7, 9, 3, 1, 6, 11, 5, 15, 12, 13];
const GEAR = new Set([2, 4]);

/**
 * El mercado entero de un reino.
 * @param {{ prices: object, scanAt: number|null }} source  readAuctionator()
 * @param {object} meta  ArkyDB.auction[reino] (lo que guarda el addon)
 */
function buildMarket(source, meta, realm) {
  const { info, names } = parseInfo(meta);
  const suffixes = asMap(meta && meta.suffixes);
  const day0 = Number(meta && meta.day0) || Math.floor(new Date(2020, 0, 1).getTime() / 1000);
  const items = [];
  let lastDay = 0;
  for (const [key, e] of Object.entries(source.prices || {})) {
    if (!e || typeof e !== 'object' || !(Number(e.m) > 0)) continue;
    const k = parseKey(key);
    if (!k) continue;
    const h = asMap(e.h);
    const l = asMap(e.l);
    const a = asMap(e.a);
    const days = [...new Set([...Object.keys(h), ...Object.keys(l)])].map(Number).filter(Number.isFinite).sort((x, y) => x - y);
    const hist = [];
    for (const d of days) {
      const low = Number(l[d] ?? h[d]) || 0;
      const high = Number(h[d] ?? l[d]) || low;
      if (low > 0) hist.push([d, low, Math.max(low, high), Number(a[d]) || 0]);
    }
    const day = hist.length ? hist[hist.length - 1][0] : null;
    if (day && day > lastDay) lastDay = day;
    const it = info.get(k.id) || null;
    let name = it && it.name ? it.name : '';
    if (name && k.suffix != null) name = suffixes[k.suffix] ? `${name} ${suffixes[k.suffix]}` : '';
    if (!name) name = names.get(key) || '';
    const prev = hist.length > 1 ? hist[hist.length - 2][1] : null;
    items.push({
      key,
      id: k.id,
      name,
      folded: name ? fold(name) : '',
      q: it ? it.q : null,
      c: it ? it.c : null,
      s: it ? it.s : null,
      slot: it ? it.slot : '',
      ilvl: k.ilvl ?? (it ? it.ilvl : null),
      req: it ? it.req : null,
      vendor: it ? it.vendor : null,
      icon: it ? it.icon : null,
      price: Number(e.m),
      qty: day != null ? Number(a[day]) || 0 : 0,
      day,
      prevDay: hist.length > 1 ? hist[hist.length - 2][0] : null,
      chg: prev ? (Number(e.m) - prev) / prev : 0,
      hist,
    });
  }
  const byKey = new Map(items.map((it) => [it.key, it]));
  const classes = asMap(meta && meta.classes);
  const subclasses = asMap(meta && meta.subclasses);
  const slots = asMap(meta && meta.slots);
  // Día del escaneo anterior al último (para «lo que más ha cambiado»).
  let prevDay = 0;
  for (const it of items) if (it.prevDay && it.prevDay > prevDay && it.prevDay < lastDay) prevDay = it.prevDay;
  return {
    realm,
    day0,
    lastDay: lastDay || null,
    prevDay: prevDay || null,
    scanAt: source.scanAt || null,
    items,
    byKey,
    classes,
    subclasses,
    slots,
    named: items.filter((it) => it.name).length,
    missing: Number(meta && meta.missing) || 0,
    hasInfo: info.size > 0,
  };
}

// ---------- Lo que se manda a la interfaz ----------

const dayMs = (m, d) => (d == null ? null : (m.day0 + d * 86400) * 1000);

/** Una fila de la lista: lo que se ve y los precios más bajos de los últimos 21 días para la gráfica pequeña. */
function row(m, it) {
  const from = (m.lastDay || it.day || 0) - HIST_DAYS + 1;
  return {
    key: it.key,
    id: it.id,
    name: it.name,
    q: it.q,
    c: it.c,
    s: it.s,
    slot: it.slot,
    slotName: it.slot ? m.slots[it.slot] || '' : '',
    className: it.c != null ? m.classes[it.c] || '' : '',
    subName: it.c != null && it.s != null ? m.subclasses[`${it.c}:${it.s}`] || '' : '',
    ilvl: it.ilvl,
    req: it.req,
    vendor: it.vendor,
    price: it.price,
    qty: it.qty,
    day: it.day,
    dayAt: dayMs(m, it.day),
    chg: it.chg,
    prevDay: it.prevDay,
    prevPrice: it.hist.length > 1 ? it.hist[it.hist.length - 2][1] : null,
    spark: it.hist.filter((h) => h[0] >= from).map((h) => [h[0], h[1]]),
  };
}

function categories(m) {
  const counts = new Map();
  for (const it of m.items) {
    const c = it.c ?? -1;
    let cat = counts.get(c);
    if (!cat) counts.set(c, (cat = { n: 0, subs: new Map(), slots: new Map() }));
    cat.n++;
    if (it.s != null) cat.subs.set(it.s, (cat.subs.get(it.s) || 0) + 1);
    if (GEAR.has(c) && it.slot) cat.slots.set(it.slot, (cat.slots.get(it.slot) || 0) + 1);
  }
  const order = (c) => {
    const i = CLASS_ORDER.indexOf(c);
    return c === -1 ? 999 : i < 0 ? 100 + c : i;
  };
  return [...counts.entries()]
    .sort((a, b) => order(a[0]) - order(b[0]))
    .map(([c, v]) => ({
      id: String(c),
      name: c === -1 ? '' : m.classes[c] || '',
      n: v.n,
      subs: [...v.subs.entries()]
        .map(([s, n]) => ({ id: String(s), name: m.subclasses[`${c}:${s}`] || '', n }))
        .sort((a, b) => b.n - a.n),
      slots: [...v.slots.entries()]
        .map(([s, n]) => ({ id: s, name: m.slots[s] || '', n }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }));
}

/** Portada: categorías, lo que más ha cambiado y de cuándo son los precios. */
function overview(m) {
  if (!m) return { available: false };
  // Con pocas unidades a la venta, un solo anuncio barato o caro mueve el precio a lo loco: solo lo que tenía
  // movimiento los dos días, y fuera los saltos de más del triple.
  const movers = m.items.filter((it) => {
    if (!it.name || !it.chg || it.day !== m.lastDay || it.prevDay !== m.prevDay || it.qty < MOVER_MIN_QTY) return false;
    const prev = it.hist[it.hist.length - 2];
    const ratio = 1 + it.chg;
    return prev[3] >= MOVER_MIN_QTY && ratio <= MOVER_MAX_RATIO && ratio >= 1 / MOVER_MAX_RATIO;
  });
  const up = movers.filter((it) => it.chg > 0).sort((a, b) => b.chg - a.chg).slice(0, 2);
  const down = movers.filter((it) => it.chg < 0).sort((a, b) => a.chg - b.chg).slice(0, 2);
  return {
    available: true,
    realm: m.realm,
    total: m.items.length,
    named: m.named,
    missing: m.missing,
    hasInfo: m.hasInfo,
    lastDay: m.lastDay,
    lastAt: dayMs(m, m.lastDay),
    prevAt: dayMs(m, m.prevDay),
    scanAt: m.scanAt,
    histDays: HIST_DAYS,
    cats: categories(m),
    movers: [...up, ...down].map((it) => row(m, it)),
  };
}

const SORTS = {
  name: (a, b) => (a.name || '￿').localeCompare(b.name || '￿', 'es'),
  price: (a, b) => a.price - b.price,
  qty: (a, b) => a.qty - b.qty,
  chg: (a, b) => a.chg - b.chg,
  ilvl: (a, b) => (a.ilvl ?? -1) - (b.ilvl ?? -1),
  req: (a, b) => (a.req ?? -1) - (b.req ?? -1),
};

/**
 * Una página de la lista.
 * opts: { cat ('' = todo, '-1' = sin datos), sub, slot, q, sort, dir ('asc'|'desc'), page, minReq, maxReq, minQ, find }
 * find: clave de un objeto; la página es la suya (para saltar a lo elegido).
 */
function query(m, opts = {}) {
  if (!m) return { total: 0, page: 1, pages: 1, rows: [] };
  const q = fold(opts.q || '').split(' ').filter(Boolean);
  const cat = opts.cat != null && opts.cat !== '' ? Number(opts.cat) : null;
  const sub = opts.sub != null && opts.sub !== '' ? Number(opts.sub) : null;
  const minReq = Number(opts.minReq) || 0;
  const maxReq = Number(opts.maxReq) || 0;
  const minQ = Number(opts.minQ) || 0;
  let list = m.items.filter((it) => {
    if (q.length) {
      if (!it.folded || !q.every((w) => it.folded.includes(w))) return false;
    } else if (cat != null && (it.c ?? -1) !== cat) {
      return false;
    }
    if (sub != null && it.s !== sub) return false;
    if (opts.slot && it.slot !== opts.slot) return false;
    if (minReq && (it.req ?? 0) < minReq) return false;
    if (maxReq && (it.req ?? 0) > maxReq) return false;
    if (minQ && (it.q ?? 0) < minQ) return false;
    return true;
  });
  const by = SORTS[opts.sort] || SORTS.qty;
  const dir = opts.dir === 'asc' ? 1 : -1;
  // Sin nombre (el juego aún no lo ha dado) siempre al final.
  list = list.sort((a, b) => (a.name ? 0 : 1) - (b.name ? 0 : 1) || by(a, b) * dir || a.key.localeCompare(b.key));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  let page = Math.min(Math.max(1, Number(opts.page) || 1), pages);
  if (opts.find) {
    const i = list.findIndex((it) => it.key === opts.find);
    if (i >= 0) page = Math.floor(i / PAGE) + 1;
  }
  return {
    total: list.length,
    page,
    pages,
    pageSize: PAGE,
    rows: list.slice((page - 1) * PAGE, page * PAGE).map((it) => row(m, it)),
  };
}

/** Las filas de unas claves (para «Siguiendo»). */
function rows(m, keys) {
  if (!m || !Array.isArray(keys)) return [];
  return keys.map((k) => m.byKey.get(String(k))).filter(Boolean).map((it) => row(m, it));
}

// ---------- Personajes ----------

/** Los personajes de la cuenta con lo que llevan (de ArkyDB.chars), del mismo reino de subasta. */
function charsOf(db, realm, icons) {
  const chars = db && db.chars && typeof db.chars === 'object' ? db.chars : {};
  return Object.entries(chars)
    .filter(([, s]) => s && typeof s === 'object' && (!realm || !s.auction || s.auction.realm === realm))
    .map(([key, s]) => {
      const c = s.character || {};
      const bags = s.bags && s.bags.items ? (Array.isArray(s.bags.items) ? s.bags.items : Object.values(s.bags.items)) : [];
      return {
        key,
        name: [c.name, c.surname].filter(Boolean).join(' '),
        className: c.class || '',
        classFile: c.classFile || '',
        race: c.race || '',
        level: Number(c.level) || 0,
        money: Number(c.money) || 0,
        portrait: icons.racePortrait(c.raceFile, c.sex),
        portraitArt: portraitArt(c.portrait),
        classIcon: icons.classIcon(c.classFile),
        // Lo que el juego dice que sabe usar (addon 0.2.18): "clase:subclase" de objeto; null si no se sabe.
        profs: typeof c.profs === 'string' && c.profs ? c.profs.split(',') : null,
        updatedAt: Number(s.updated) ? Number(s.updated) * 1000 : null,
        bags: bags.filter((it) => it && it.id != null),
      };
    });
}

/** Ruta del retrato nuevo (addon 0.2.18) para arkymap://t/atlas/…, o null. */
function portraitArt(p) {
  if (!p || typeof p !== 'object') return null;
  const file = Number(p.file);
  const coords = [p.l, p.r, p.t, p.b].map(Number);
  if (!Number.isInteger(file) || file <= 0 || coords.some((v) => !Number.isFinite(v) || v < 0 || v > 1)) return null;
  return `atlas/${file}/${coords.map((v) => Math.round(v * 1e5)).join('_')}.png`;
}

/** Qué hacer con algo de la mochila (las mismas reglas que la marca de la mochila). */
function verdict(b, price) {
  if (Number(b.classID) === 12) return { k: 'no', why: 'quest' };
  if (b.bound) return { k: 'no', why: 'bound' };
  const vendor = Number(b.vendor) || 0;
  const gain = price ? auctionData.auctionGain({ ah: price, vendor, count: b.count, classID: b.classID }) : 0;
  if (gain) return { k: 'ah', gain };
  if (vendor) return { k: 'shop' };
  if (price) return { k: 'no', why: 'little' };
  return { k: 'no', why: 'noPrice' };
}

/**
 * Lo que llevas: por personaje, cada cosa de las bolsas con su precio de ahora en la subasta y qué hacer con ella.
 * opts: { who ('' = todos), filter ('all'|'ah'|'shop'|'no'), page,
 *         sort ('name'|'char'|'count'|'ah'|'shop'|'what'; por defecto 'what', lo que conviene subastar primero), dir }
 */
function mine(m, db, icons, opts = {}) {
  const chars = charsOf(db, m && m.realm, icons);
  const priceOf = (b) => {
    const it = m && m.byKey.get(String(b.id));
    return it ? it.price : Number(b.ah) || 0;
  };
  const all = [];
  const summary = chars.map((c) => {
    let value = 0;
    for (const b of c.bags) {
      const count = Number(b.count) || 1;
      const price = priceOf(b);
      const v = verdict({ ...b, count }, price);
      if (v.k !== 'no' || v.why === 'little') value += price * count;
      if (!opts.who || opts.who === c.key) {
        const it = m && m.byKey.get(String(b.id));
        all.push({
          char: c.key,
          id: b.id,
          key: it ? it.key : null,
          name: b.name || (it && it.name) || '',
          q: b.quality ?? (it ? it.q : null),
          count,
          price,
          vendor: Number(b.vendor) || 0,
          v,
        });
      }
    }
    const { bags, ...rest } = c;
    void bags;
    return { ...rest, value };
  });
  const sellable = all.filter((r) => r.v.k !== 'no' || r.v.why === 'little');
  const shown = opts.who ? chars.filter((c) => c.key === opts.who) : chars;
  const totals = {
    ah: sellable.reduce((s, r) => s + r.price * r.count, 0),
    shop: sellable.reduce((s, r) => s + r.vendor * r.count, 0),
    gain: all.reduce((s, r) => s + (r.v.gain || 0), 0),
    money: shown.reduce((s, c) => s + c.money, 0),
  };
  const counts = { all: all.length, ah: 0, shop: 0, no: 0 };
  for (const r of all) counts[r.v.k]++;
  // Orden: por la columna pulsada; por defecto (y para desempatar), primero lo que conviene subastar.
  const order = { ah: 0, shop: 1, no: 2 };
  const byDefault = (a, b) =>
    order[a.v.k] - order[b.v.k] || (b.v.gain || 0) - (a.v.gain || 0) || b.price * b.count - a.price * a.count || a.name.localeCompare(b.name, 'es');
  const charName = new Map(chars.map((c) => [c.key, c.name]));
  // Lo que no se vende sale con «—» en Subasta y Tienda: cuenta como 0.
  const ahOf = (r) => (r.v.k === 'no' ? 0 : r.price * r.count);
  const shopOf = (r) => (r.v.k === 'no' ? 0 : r.vendor * r.count);
  const MINE_SORTS = {
    name: (a, b) => a.name.localeCompare(b.name, 'es'),
    char: (a, b) => (charName.get(a.char) || '').localeCompare(charName.get(b.char) || '', 'es'),
    count: (a, b) => a.count - b.count,
    ah: (a, b) => ahOf(a) - ahOf(b),
    shop: (a, b) => shopOf(a) - shopOf(b),
    what: (a, b) => byDefault(b, a),
  };
  const by = MINE_SORTS[opts.sort] || MINE_SORTS.what;
  const dir = opts.sort ? (opts.dir === 'asc' ? 1 : -1) : -1;
  const list = all
    .filter((r) => !opts.filter || opts.filter === 'all' || r.v.k === opts.filter)
    .sort((a, b) => by(a, b) * dir || byDefault(a, b));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const page = Math.min(Math.max(1, Number(opts.page) || 1), pages);
  return {
    chars: summary,
    totals,
    counts,
    cut: CUT,
    total: list.length,
    page,
    pages,
    pageSize: PAGE,
    rows: list.slice((page - 1) * PAGE, page * PAGE),
  };
}

/** Ficha de un objeto: su fila, el historial entero, quién lo lleva y tus personajes (para ver quién puede usarlo). */
function item(m, db, icons, key) {
  const it = m && m.byKey.get(String(key));
  if (!it) return null;
  const owned = [];
  const chars = [];
  for (const c of charsOf(db, m.realm, icons)) {
    const { bags, ...rest } = c;
    chars.push(rest);
    if (it.key.includes(':')) continue;
    const n = bags.filter((b) => Number(b.id) === it.id).reduce((s, b) => s + (Number(b.count) || 1), 0);
    if (n) owned.push({ char: rest, n });
  }
  return { ...row(m, it), hist: it.hist.map(([d, low, high, avail]) => [d, dayMs(m, d), low, high, avail]), owned, chars };
}

/** Para la IA y la mochila: la lista de siempre de auction.cjs (solo lo que tiene nombre). */
function toAuction(m, meta) {
  if (!m) return null;
  return auctionData.normalizeAuction(
    {
      addon: 'Auctionator',
      day0: m.day0,
      updated: meta && meta.updated,
      items: m.items
        .filter((it) => it.name)
        .map((it) => ({ id: it.id, key: it.key.includes(':') ? it.key : undefined, name: it.name, price: it.price, qty: it.qty, day: it.day, ilvl: it.key.startsWith('g:') ? it.ilvl : undefined })),
    },
    m.realm,
  );
}

// ---------- Con caché ----------

/**
 * Lee el mercado del reino de la subasta junto a ArkyAI.lua, con caché mientras no cambien los archivos.
 * Devuelve null si no hay archivo de Auctionator o ese reino no está.
 */
function createMarketReader() {
  let last = { stamp: '', market: null };
  return function readMarket(svFile, db, realm) {
    if (!svFile || !realm) return null;
    const file = path.join(path.dirname(svFile), 'Auctionator.lua');
    let mtime;
    try {
      mtime = fs.statSync(file).mtimeMs;
    } catch {
      return null;
    }
    const meta = db && db.auction && typeof db.auction === 'object' ? db.auction[realm] : null;
    const stamp = `${file}|${mtime}|${realm}|${meta ? meta.updated : ''}`;
    if (last.stamp === stamp) return last.market;
    const source = readAuctionator(file, realm);
    const market = source ? buildMarket(source, meta || {}, realm) : null;
    last = { stamp, market };
    return market;
  };
}

module.exports = {
  readCbor,
  luaStringAt,
  readAuctionator,
  parseKey,
  buildMarket,
  overview,
  query,
  rows,
  mine,
  item,
  toAuction,
  portraitArt,
  createMarketReader,
  PAGE,
};

  }
};
const cache = {};
const req = (name) => {
  if (/^(node:)?(fs|path)$/.test(name)) return {};
  const key = './' + name.replace(/^\.\//, '');
  if (cache[key]) return cache[key].exports;
  const module = { exports: {} };
  cache[key] = module;
  defs[key](module, module.exports, req);
  return module.exports;
};
return req;
})();
// El Mercado en la web (vistas y demo): el motor de la app (market.cjs, que make-boot.cjs mete en __arkyRequire)
// con los datos de market-<idioma>.json (build-fixtures.cjs) en lugar del archivo de Auctionator. Se piden la
// primera vez que se abre el Mercado o se pregunta por un precio. Va después del puente falso (stub.js).
(() => {
  const M = window.__arkyRequire('market.cjs');
  const icons = window.__arkyRequire('wow-icons.cjs');
  const { fold } = window.__arkyRequire('auction.cjs');
  let loading = null;

  // Cada objeto viene en una fila: [clave, id, nombre, calidad, clase, subclase, ranura, nivel, nivel pedido, tienda,
  // precio, a la venta, día, día anterior, cambio, historial]. Se monta como lo deja buildMarket de market.cjs.
  function build(d) {
    const items = d.items.map(([key, id, name, q, c, s, slot, ilvl, req, vendor, price, qty, day, prevDay, chg, hist]) => ({
      key,
      id,
      name,
      folded: name ? fold(name) : '',
      q,
      c,
      s,
      slot,
      ilvl,
      req,
      vendor,
      icon: null,
      price,
      qty,
      day,
      prevDay,
      chg,
      hist,
    }));
    const m = {
      realm: d.realm,
      day0: d.day0,
      lastDay: d.lastDay,
      prevDay: d.prevDay,
      scanAt: d.scanAt,
      items,
      byKey: new Map(items.map((it) => [it.key, it])),
      classes: d.classes,
      subclasses: d.subclasses,
      slots: d.slots,
      named: items.filter((it) => it.name).length,
      missing: 0,
      hasInfo: true,
    };
    // Los iconos de sus objetos, para getItemIcons del puente falso
    window.__ICONS = Object.assign(window.__ICONS || {}, d.icons);
    return { m, db: { chars: d.chars }, icons };
  }

  const load = () =>
    loading ||
    (loading = fetch(`market-${window.__LANG || 'en'}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d ? build(d) : null))
      .catch(() => null));

  const api = window.arky;
  api.marketOverview = async () => {
    const k = await load();
    return k ? M.overview(k.m) : { available: false };
  };
  api.marketQuery = async (opts) => M.query((await load())?.m || null, opts || {});
  api.marketRows = async (keys) => M.rows((await load())?.m || null, keys);
  api.marketItem = async (key) => {
    const k = await load();
    return k ? M.item(k.m, k.db, k.icons, key) : null;
  };
  api.marketMine = async (opts) => {
    const k = await load();
    return k ? M.mine(k.m, k.db, k.icons, opts || {}) : null;
  };
  // Para las respuestas de la demo (demo.js): el mercado ya montado
  window.__market = load;
})();

// Demo de la web (web/demo/): lo que cambia del puente falso (stub.js) para que se pueda usar la app de verdad.
// Las respuestas no son de una IA: salen de los datos del personaje que se ve (misión, objeto, equipo o profesión
// adjuntos, el Diario y su recorrido, qué vender, precios del Mercado) o son de ejemplo, y se escriben poco a poco
// como las de verdad. La página puede abrirla ya en el Mercado o en el repaso del día (open= en el hash, o un
// mensaje { arkyDemo: 'open', what: 'market' | 'replay', char }).
(() => {
  const es = window.__LANG === 'es';
  // El personaje que se ve (cambia con la cabecera): se mira al empezar cada respuesta
  let ctx = window.__CTX || {};
  const api = window.arky;
  const listeners = { chunk: new Set(), status: new Set(), memory: new Set() };
  const on = (set) => (cb) => {
    set.add(cb);
    return () => set.delete(cb);
  };
  const emit = (set, v) => set.forEach((cb) => cb(v));

  // Cerrar (Esc, minimizar o la X): avisa a la página para que quite la app de encima del juego.
  api.hide = () => parent.postMessage({ arkyDemo: 'hide' }, '*');
  // Dentro de la página, el foco y scrollIntoView de la app moverían también la página de fuera: aquí solo
  // mueven lo de dentro (el foco no desplaza nada y scrollIntoView, solo su contenedor con scroll).
  // Y como la página la abre sola al cargar, la app no se lleva el teclado (el cuadro del chat se enfoca al
  // arrancar) hasta que no se usa: si no, las flechas y la barra espaciadora ya no moverían la página.
  const focus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (o) {
    if (window.parent !== window && !document.hasFocus()) return;
    return focus.call(this, { ...(o || {}), preventScroll: true });
  };
  Element.prototype.scrollIntoView = function (o) {
    const block = (o && typeof o === 'object' && o.block) || (o === false ? 'end' : 'start');
    let p = this.parentElement;
    while (p && !(p.scrollHeight > p.clientHeight && /(auto|scroll)/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
    if (!p) return;
    const r = this.getBoundingClientRect();
    const b = p.getBoundingClientRect();
    let dy = 0;
    if (block === 'start') dy = r.top - b.top;
    else if (block === 'end') dy = r.bottom - b.bottom;
    else if (block === 'center') dy = (r.top + r.bottom - b.top - b.bottom) / 2;
    else if (r.top < b.top) dy = r.top - b.top;
    else if (r.bottom > b.bottom) dy = r.bottom - b.bottom;
    p.scrollBy({ top: dy, behavior: o && o.behavior === 'smooth' ? 'smooth' : 'auto' });
  };
  // Ajustes en la demo: solo Apariencia (lo demás es de cuenta, juego y Windows).
  const css = document.createElement('style');
  css.textContent = '.s-cat:not([data-page="apariencia"]){display:none!important}';
  document.head.appendChild(css);

  // Alt+Q también la oculta, como el atajo del juego (en la app lo hace Electron, aquí no hay atajo global)
  addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && (e.key === 'q' || e.key === 'Q')) {
      e.preventDefault();
      api.hide();
    }
  });
  api.openLinkBeside = async (url) => {
    window.open(url, '_blank', 'noopener');
    return true;
  };
  api.copyWay = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* sin permiso: no pasa nada */
    }
    return true;
  };

  // El mapa del Diario: solo la zona del recorrido de ejemplo, en map/ (dev/web-shots/map-tiles.cjs)
  api.openMapInfo = async () => fetch('map/info.json').then((r) => r.json());
  const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    configurable: true,
    get() {
      return d.get.call(this);
    },
    set(v) {
      if (typeof v === 'string' && v.startsWith('arkymap://t/')) v = 'map/' + v.slice(12).replace(/\?.*$/, '').replace(/\.png$/, '.webp');
      d.set.call(this, v);
    },
  });

  // «Capturar WoW» y subir imagen: la captura de Vallefresno de la web
  const shot = { id: 'demo-glade', thumb: '../img/ashenvale-glade-960.webp', width: 1919, height: 1079 };
  api.captureWow = async () => ({ ok: true, image: shot });
  api.pickImage = async () => ({ ok: true, image: shot });
  api.imageFromData = async () => ({ ok: true, image: shot });
  api.getImage = async () => '../img/ashenvale-glade.webp';

  // Memoria
  let mem = [{ id: 'm1', text: es ? 'Prefiere entregar las misiones por zonas' : 'Prefers to turn in quests zone by zone', source: 'ai', createdAt: Date.now() - 864e5 }];
  const memChanged = () => (emit(listeners.memory, mem), mem);
  api.onMemory = on(listeners.memory);
  api.memoryList = async () => mem;
  api.memoryAdd = async (text) => ((mem = [...mem, { id: `m${Date.now()}`, text, source: 'user', createdAt: Date.now() }]), memChanged());
  api.memoryUpdate = async (id, text) => ((mem = mem.map((m) => (m.id === id ? { ...m, text, updatedAt: Date.now() } : m))), memChanged());
  api.memoryRemove = async (id) => ((mem = mem.filter((m) => m.id !== id)), memChanged());
  api.memoryClear = async () => ((mem = []), memChanged());

  // ---------- Respuestas de ejemplo ----------
  const money = (c) => {
    const g = Math.floor(c / 10000);
    const s = Math.floor((c % 10000) / 100);
    const k = c % 100;
    const parts = es ? [g && `${g} de oro`, s && `${s} de plata`, k && `${k} de cobre`] : [g && `${g} gold`, s && `${s} silver`, k && `${k} copper`];
    return parts.filter(Boolean).join(es ? ' y ' : ' ') || (es ? '0 de cobre' : '0 copper');
  };
  const km = (m) => (es ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${(m / 1000).toFixed(1)} km`);
  const has = (text, name) => name && text.includes(name.toLowerCase());
  const demoNote = es
    ? '\n\n*(Esto es una demo con un personaje de ejemplo: las respuestas están preparadas. En la app, cada pregunta tiene su respuesta sobre tu partida.)*'
    : '\n\n*(This is a demo with a sample character, so the answers are prepared. In the app, every question gets its own answer about your game.)*';

  function questAnswer(q) {
    const left = q.objectives.filter((o) => !o.done).map((o) => `- ${o.text}`);
    const t = q.turnIn;
    let out = `**${q.title}** (${q.zone}${q.level ? (es ? `, nivel ${q.level}` : `, level ${q.level}`) : ''}).\n\n`;
    if (q.complete) out += es ? 'Ya la tienes completa: solo falta entregarla.' : "It's complete: you just need to turn it in.";
    else if (left.length) out += (es ? 'Te queda:\n\n' : 'Still to do:\n\n') + left.join('\n');
    if (t) {
      out += es ? `\n\nSe entrega a ${t.name}${t.zone ? ` en ${t.zone}` : ''}.` : `\n\nTurn it in to ${t.name}${t.zone ? ` in ${t.zone}` : ''}.`;
      if (t.way) out += (es ? ' Pega esto en el chat de WoW para tener la flecha:' : ' Paste this into WoW chat for the arrow:') + `\n\n\`\`\`\n${t.way}\n\`\`\``;
    }
    return out;
  }

  function itemAnswer(i) {
    let out = `**${i.name}**${i.count > 1 ? ` (${i.count})` : ''}. `;
    if (i.bound) return out + (es ? 'Está ligado: no se puede subastar. Si no te sirve, véndelo en la tienda.' : "It's soulbound, so you can't auction it. If you don't need it, vendor it.");
    if (i.ah) out += es ? `En la subasta va por unos ${money(i.ah)} cada uno` : `It goes for about ${money(i.ah)} each at the auction house`;
    if (i.vendor) out += i.ah ? (es ? ` y en la tienda te dan ${money(i.vendor)}. ` : `, and a vendor pays ${money(i.vendor)}. `) : es ? `En la tienda te dan ${money(i.vendor)}. ` : `A vendor pays ${money(i.vendor)}. `;
    else if (i.ah) out += '. ';
    if (i.auctionGain) out += es ? `Subástalo: ganas unos ${money(i.auctionGain)} más, ya sin el 5% de comisión.` : `Auction it: you get about ${money(i.auctionGain)} more, after the 5% cut.`;
    else if (i.vendor) out += es ? 'Véndelo en la tienda: la subasta no compensa.' : "Vendor it: the auction house isn't worth it.";
    return out;
  }

  function gearAnswer(e) {
    const stats = Object.entries(e.stats || {}).map(([k, v]) => `${ctx.stats?.labels?.[k] || k} ${v}`);
    return (
      (es ? `Llevas **${e.name}** en ${e.slot.toLowerCase()}` : `You have **${e.name}** in your ${e.slot.toLowerCase()} slot`) +
      (e.ilvl ? (es ? `, nivel de objeto ${e.ilvl}` : `, item level ${e.ilvl}`) : '') +
      (stats.length ? `: ${stats.join(', ')}.` : '.') +
      (es ? '\n\nEn la hoja de personaje (panel Equipo) ves tu nivel de objeto medio para compararlo.' : '\n\nThe character sheet (Gear panel) shows your average item level to compare it.')
    );
  }

  function professionAnswer(p) {
    const left = p.max - p.rank;
    return es
      ? `**${p.name}**: ${p.rank} de ${p.max}. ` + (left > 0 ? `Te quedan ${left} puntos para el tope de este rango; al llegar, busca a un instructor para aprender el siguiente.` : 'Estás en el tope del rango: busca a un instructor para aprender el siguiente.')
      : `**${p.name}**: ${p.rank} out of ${p.max}. ` + (left > 0 ? `${left} more points to the cap of this rank; then find a trainer to learn the next one.` : "You're at the cap of this rank: find a trainer to learn the next one.");
  }

  function journalAnswer() {
    const day = ctx.huellas?.days?.[ctx.huellas.days.length - 1];
    if (!day) return es ? 'Tu diario aún está vacío.' : 'Your journal is still empty.';
    const firsts = day.firsts.slice(0, 3).join(', ');
    return es
      ? `**${km(day.total)}** en total: ${km(day.m.pie)} a pie, ${km(day.m.vuelo)} en vuelo y ${km(day.m.fantasma)} como fantasma. ${day.quests} misiones, ${day.mobs} mobs y ${day.deaths} muertes.` +
          (firsts ? ` Lugares nuevos: ${firsts}.` : '') +
          '\n\nEn el panel **Diario** (a la derecha) tienes el día entero, y el recorrido en el mapa.'
      : `**${km(day.total)}** in total: ${km(day.m.pie)} on foot, ${km(day.m.vuelo)} flying and ${km(day.m.fantasma)} as a ghost. ${day.quests} quests, ${day.mobs} mobs and ${day.deaths} deaths.` +
          (firsts ? ` New places: ${firsts}.` : '') +
          '\n\nThe **Journal** panel (on the right) has the whole day, and your path on the map.';
  }

  function sellAnswer() {
    const best = (ctx.details?.items || []).filter((i) => i.auctionGain > 0).sort((a, b) => b.auctionGain - a.auctionGain).slice(0, 3);
    if (!best.length) return es ? 'Ahora nada compensa subastarlo.' : 'Nothing is worth auctioning right now.';
    return (
      (es ? 'Lo que más compensa subastar:\n\n' : 'Best to auction:\n\n') +
      best.map((i, n) => `${n + 1}. **${i.name}**: +${money(i.auctionGain)}`).join('\n') +
      (es ? '\n\nEn el panel **Objetos**, la moneda dorada marca todo lo que vale más en la subasta.' : '\n\nIn the **Items** panel, the gold coin marks everything worth more at the auction house.')
    );
  }

  const pct = (x) => `${x > 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}%`;
  const num = (n) => n.toLocaleString(es ? 'es-ES' : 'en-US');

  /** Un objeto del Mercado (la ficha de market.cjs): precio de ahora, cómo ha ido, la tienda y quién lo lleva. */
  function marketAnswer(it) {
    const lows = it.hist.map((h) => h[2]);
    const low = Math.min(...lows);
    const high = Math.max(...lows);
    let out = es
      ? `**${it.name}** va por **${money(it.price)}** cada uno en la subasta` + (it.prevPrice ? ` (${pct(it.chg)} desde el escaneo anterior).` : '.')
      : `**${it.name}** sells for **${money(it.price)}** each at the auction house` + (it.prevPrice ? ` (${pct(it.chg)} since the previous scan).` : '.');
    if (it.hist.length > 1)
      out += es
        ? ` En los últimos ${it.hist.length} días ha ido de ${money(low)} a ${money(high)}, y ahora hay ${num(it.qty)} a la venta.`
        : ` Over the last ${it.hist.length} days it went between ${money(low)} and ${money(high)}, with ${num(it.qty)} on sale now.`;
    if (it.vendor) out += es ? ` En la tienda te dan ${money(it.vendor)}.` : ` A vendor pays ${money(it.vendor)}.`;
    for (const o of it.owned) {
      const ah = Math.round(it.price * o.n * 0.95);
      out += es
        ? `\n\n${o.char.name} lleva ${o.n}: unos ${money(ah)} en la subasta, ya sin el 5% de comisión` + (it.vendor ? `, frente a ${money(it.vendor * o.n)} en la tienda.` : '.')
        : `\n\n${o.char.name} has ${o.n}: about ${money(ah)} at the auction house after the 5% cut` + (it.vendor ? `, against ${money(it.vendor * o.n)} from a vendor.` : '.');
    }
    return (
      out +
      (es
        ? '\n\nEn el **Mercado** (la moneda al fondo de la barra derecha) tienes su gráfica y quién de tus personajes lo lleva.'
        : '\n\nThe **Market** (the coin at the bottom of the right bar) has its chart and which of your characters carry it.')
    );
  }

  /** Por dónde fue el último día del Diario: los sitios en orden, a qué hora y cómo verlo en el mapa. */
  function routeAnswer() {
    const day = ctx.huellas?.days?.[ctx.huellas.days.length - 1];
    if (!day || !day.route?.length) return es ? 'Tu diario aún está vacío.' : 'Your journal is still empty.';
    const clock = (s) => `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
    const stops = [];
    for (const r of day.route) if (!stops.length || stops[stops.length - 1].place !== r.place) stops.push(r);
    const shown = stops.length > 7 ? [...stops.slice(0, 4), ...stops.slice(-3)] : stops;
    const lines = shown.map((r, i) => `${i === 4 && stops.length > 7 ? '- …\n' : ''}- ${clock(r.t)}: ${r.place}${r.first ? (es ? ' (primera vez)' : ' (first time)') : ''}`);
    return (
      (es ? `**${km(day.total)}** ese día, por estos sitios:\n\n` : `**${km(day.total)}** that day, through these places:\n\n`) +
      lines.join('\n') +
      (es
        ? `\n\nEn el panel **Diario**, abre el mapa en grande y dale a ▶: verás el día como un vídeo, con ${day.mobs} mobs y ${day.deaths} muertes en su momento.`
        : `\n\nIn the **Journal** panel, open the map in big and press ▶: you'll watch the day like a video, with ${day.mobs} mobs and ${day.deaths} deaths at their time.`)
    );
  }

  /** El objeto del Mercado que se nombra (el de nombre más largo, para no quedarse con uno que lo contiene). */
  async function marketItemIn(t) {
    const k = window.__market ? await window.__market() : null;
    if (!k) return null;
    const hit = k.m.items.filter((it) => has(t, it.name)).sort((a, b) => b.name.length - a.name.length)[0];
    return hit ? api.marketItem(hit.key) : null;
  }

  async function reply(text) {
    ctx = window.__currentCtx ? window.__currentCtx() : ctx;
    const t = text.toLowerCase();
    const D = ctx.details || {};
    const q = (D.quests || []).find((x) => has(t, x.title));
    if (q) return { text: questAnswer(q) };
    // Precios: los del Mercado si está (incluye lo que llevas); si no, los de la mochila
    const mi = await marketItemIn(t);
    if (mi) return { text: marketAnswer(mi) };
    const i = (D.items || []).find((x) => has(t, x.name));
    if (i) return { text: itemAnswer(i) };
    const e = (D.equipment || []).find((x) => has(t, x.name));
    if (e) return { text: gearAnswer(e) };
    const p = (ctx.professions || []).find((x) => has(t, x.name));
    if (p) return { text: professionAnswer(p) };
    if (/forget|olvida/.test(t)) {
      const f = mem[mem.length - 1];
      if (f) mem = mem.slice(0, -1);
      memChanged();
      return { text: es ? 'Hecho, ya no lo recuerdo.' : "Done, I've forgotten it.", memory: { saved: [], forgotten: f ? [f.text] : [] } };
    }
    if (/remember|recuerda/.test(t)) {
      const what = text.replace(/^.*?(remember that|remember|recuerda que|recuerda)\s*/i, '').replace(/[.!?]+$/, '');
      const saved = what ? what[0].toUpperCase() + what.slice(1) : es ? 'Lo que me has dicho' : 'What you told me';
      mem = [...mem, { id: `m${Date.now()}`, text: saved, source: 'ai', createdAt: Date.now() }];
      memChanged();
      return { text: es ? 'Apuntado, lo tendré en cuenta en todos los chats.' : "Got it, I'll keep it in mind in every chat.", memory: { saved: [saved], forgotten: [] } };
    }
    if (/route|path|where did i go|replay|map|recorrido|ruta|por dónde|repaso|mapa|camino/.test(t)) return { text: routeAnswer() };
    if (/today|did i do|journal|walk|km|first day|hoy|hice|diario|anduve|primer día/.test(t)) return { text: journalAnswer() };
    if (/sell|vendor|auction|gold|money|vend|subast|oro|dinero/.test(t)) return { text: sellAnswer() };
    if (/guide|video|youtube|dungeon|wailing|guía|vídeo|video|mazmorra|lamentos/.test(t)) return { text: (es ? 'Aquí tienes una guía de las Cuevas de los Lamentos:' : "Here's a guide to Wailing Caverns:") + '\n\nhttps://www.youtube.com/watch?v=aMzMc5UtOQw', search: true };
    if (/thrall|lore|horde|horda|alliance|alianza/.test(t))
      return {
        search: true,
        text: es
          ? 'La Horda y la Alianza vienen de guerras muy antiguas: los orcos llegaron a Azeroth por el Portal Oscuro y, tras su derrota, Thrall los liberó y los trajo a Kalimdor. Hoy los gobierna desde Orgrimmar.' + demoNote
          : 'The Horde and the Alliance go back a long way: the orcs came to Azeroth through the Dark Portal and, after their defeat, Thrall freed them and brought them to Kalimdor. He rules them from Orgrimmar today.' + demoNote,
      };
    if (/image|screenshot|captura|imagen|place|sitio|where am i|dónde estoy/.test(t))
      return { text: es ? `Estás en **${ctx.character?.zone}** (${ctx.character?.subzone}), en las coordenadas ${ctx.character?.x}, ${ctx.character?.y}.` : `You're in **${ctx.character?.zone}** (${ctx.character?.subzone}), at ${ctx.character?.x}, ${ctx.character?.y}.` };
    return {
      text: es
        ? '¡Hola! Prueba lo que haría con tu partida:\n\n- Haz clic en una misión del panel **Misiones** y pregunta por ella.\n- Abre **Objetos** y adjunta algo para saber si venderlo.\n- Pregunta «¿por dónde anduve?» o abre el mapa del **Diario** en grande y dale a ▶.\n- Abre el **Mercado** (la moneda de abajo) y pregunta por cualquier objeto.\n- Dile «recuerda que…» y lo guardo en la memoria.' + demoNote
        : 'Hi! Try what I would do with your game:\n\n- Click a quest in the **Quests** panel and ask about it.\n- Open **Items** and attach something to see if it\'s worth selling.\n- Ask "where did I go?" or open the **Journal** map in big and press ▶.\n- Open the **Market** (the coin at the bottom) and ask about any item.\n- Say "remember that…" and I\'ll save it to memory.' + demoNote,
    };
  }

  // ---------- Abrir el Mercado o el repaso del día desde la página ----------
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const until = async (fn, ms = 8000) => {
    const end = Date.now() + ms;
    let v = fn();
    while (!v && Date.now() < end) {
      await wait(120);
      v = fn();
    }
    return v;
  };
  async function openWhat(what) {
    // Lo que estuviera abierto encima (el Mercado o el mapa en grande), fuera
    document.querySelector('.h-map-big .close-btn')?.click();
    document.querySelector('.mk-box .close-btn')?.click();
    await wait(150);
    if (what === 'market') {
      (await until(() => document.querySelector('.rbtn[data-id="market"]')))?.click();
    } else if (what === 'replay') {
      const rail = await until(() => document.querySelector('.rbtn[data-id="huellas"]'));
      if (rail && rail.getAttribute('aria-pressed') !== 'true') rail.click();
      // Su primer día (el del gif de la página), que es el anterior al último
      const cur = window.__currentCtx ? window.__currentCtx() : ctx;
      if ((cur.huellas?.days?.length || 0) > 1) {
        (await until(() => document.querySelector('.h-daynav .ib')))?.click();
        await wait(500);
      }
      (await until(() => document.querySelector('.h-map .h-map-tools button')))?.click();
      const play = await until(() => document.querySelector('.rp-bar .rp-play'));
      await wait(700);
      play?.click();
    }
  }
  addEventListener('message', (e) => {
    if (e.source !== parent || !e.data || e.data.arkyDemo !== 'open') return;
    if (e.data.char && window.__setChar) window.__setChar(e.data.char);
    setTimeout(() => openWhat(e.data.what), 350);
  });
  const OPEN = new URLSearchParams(location.hash.slice(1)).get('open');
  if (OPEN) addEventListener('load', () => setTimeout(() => openWhat(OPEN), 1200));

  const aborted = new Set();
  api.onChunk = on(listeners.chunk);
  api.onStatus = on(listeners.status);
  api.abortChat = (id) => aborted.add(id);
  api.sendChat = async (requestId, messages) => {
    const last = [...messages].reverse().find((m) => m.role === 'user');
    const r = await reply(last?.content || '');
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    if (r.search) {
      emit(listeners.status, { requestId, status: 'searching' });
      await wait(1100);
      emit(listeners.status, { requestId, status: '' });
    }
    await wait(700 + Math.random() * 500);
    let sent = '';
    const parts = r.text.match(/\S+\s*|\s+/g) || [];
    for (const p of parts) {
      if (aborted.has(requestId)) return { ok: true, aborted: true, text: sent };
      emit(listeners.chunk, { requestId, delta: p });
      sent += p;
      await wait(18 + Math.random() * 22);
    }
    return { ok: true, text: r.text, memory: r.memory };
  };
})();

if (window.__LANG === 'es') {
// Chats de ejemplo (inventados) para las vistas y la demo de la web, en español. Clave arky.chats.v2.
// Son del personaje de ejemplo (window.__CTX): c1 la guía de YouTube de las Cuevas de los Lamentos, c8 su primer día
// en el Diario y c9 su paño de lino en el Mercado; los dos últimos se escriben con sus datos.
(() => {
  const now = Date.now();
  const H = 3600e3;
  const ctx = window.__CTX || {};
  const money = (c) => {
    const g = Math.floor(c / 10000);
    const s = Math.floor((c % 10000) / 100);
    const k = c % 100;
    return [g && `${g} de oro`, s && `${s} de plata`, k && `${k} de cobre`].filter(Boolean).join(' y ') || '0 de cobre';
  };
  const km = (m) => `${(m / 1000).toFixed(1).replace('.', ',')} km`;

  const first = ctx.huellas?.days?.[0];
  const linen = ctx._demo?.linen;
  const has = (ctx.details?.items || []).find((i) => i.id === 2589);

  const chats = [
    {
      id: 'c1',
      title: 'Guía en vídeo de las Cuevas de los Lamentos',
      updatedAt: now - 0.1 * H,
      messages: [
        { id: 'u1', role: 'user', content: '¿Hay alguna guía en vídeo de las Cuevas de los Lamentos?' },
        {
          id: 'a1',
          role: 'assistant',
          content:
            'Las Cuevas de los Lamentos son la gran mazmorra de la Horda en Los Baldíos, para los niveles 17 a 24: déjala para después del Bosque de Argénteos. Son un laberinto, así que elige una ruta y no te salgas de ella.\n\n1. La entrada es una cueva en las colinas al suroeste de El Cruce, en Los Baldíos.\n2. Coge **Erradicación de descarriados** de Ebru en la entrada: los descarriados que pide están todos en el camino principal.\n3. Habla con el Discípulo de Naralex al empezar: cuando caigan los cuatro Druidas del Colmillo, te escolta para despertar a Naralex.\n\nEsta guía enseña la ruta entera sin perderse:\n\nhttps://www.youtube.com/watch?v=aMzMc5UtOQw\n\nEbru está en la entrada de la cueva:\n\n```\n/way #1413 46 35.7 Ebru\n```',
        },
      ],
    },
  ];

  if (first) {
    const [from, to] = first.levels || [];
    const last = first.route[first.route.length - 1];
    chats.push({
      id: 'c8',
      title: '¿Qué tal mi primer día?',
      updatedAt: now - 0.2 * H,
      messages: [
        { id: 'u8', role: 'user', content: '¿Qué tal mi primer día?' },
        {
          id: 'a8',
          role: 'assistant',
          content:
            `Un gran comienzo: del **nivel ${from} al ${to}** en una tarde. Anduviste **${km(first.total)}**, completaste ${first.quests} misiones y acabaste con ${first.mobs} mobs.` +
            (first.firsts.length ? ` Empezaste en ${first.firsts[0]} y pisaste ${first.firsts.length} sitios por primera vez` : '') +
            (last ? `, y terminaste el día en ${last.place}.` : '.') +
            (first.deaths ? ` Moriste ${first.deaths} ${first.deaths === 1 ? 'vez' : 'veces'}, y todas están marcadas en el mapa.` : '') +
            '\n\nPara verlo otra vez, abre en grande el mapa del panel **Diario** y dale a ▶: la raya se va dibujando por donde fuiste, con cada mob y cada muerte en su momento.',
        },
      ],
    });
  }

  if (linen && has) {
    const ah = Math.round(linen.price * has.count * 0.95);
    const shop = linen.vendor * has.count;
    chats.push({
      id: 'c9',
      title: `¿Vendo mi ${linen.name}?`,
      updatedAt: now - 3 * H,
      messages: [
        {
          id: 'u9',
          role: 'user',
          content: `¿Me compensa vender el ${linen.name}?`,
          attachments: [{ kind: 'item', key: 'market:2589', label: linen.name, quality: 1, icon: 'inv_fabric_linen_01', detail: `${linen.name} (${has.count})` }],
        },
        {
          id: 'a9',
          role: 'assistant',
          content:
            `Sí, en la subasta. Va por **${money(linen.price)}** cada uno` +
            (linen.prevPrice ? ` (${linen.chg > 0 ? 'ha subido' : 'ha bajado'} desde ${money(linen.prevPrice)} en el escaneo anterior)` : '') +
            `, y en la tienda solo te dan ${money(linen.vendor)}.\n\n` +
            `Con los ${has.count} que llevas, son unos **${money(ah)}** en la subasta, ya sin el 5% de comisión, frente a ${money(shop)} en la tienda. ` +
            `Hay ${linen.qty.toLocaleString('es-ES')} a la venta: se mueve rápido.\n\n` +
            `Abre el **Mercado** (la moneda al fondo de la barra derecha) para ver su precio de los últimos ${linen.days} días.`,
        },
      ],
    });
  }

  const list = chats.map((c) => ({ createdAt: c.updatedAt, char: ctx.charKey, ...c }));
  localStorage.setItem('arky.chats.v2', JSON.stringify({ conversations: list, activeId: window.__ACTIVE || 'c1' }));
})();

} else {
// Chats de ejemplo (inventados) para las vistas y la demo de la web, en inglés. Clave arky.chats.v2.
// Son del personaje de ejemplo (window.__CTX): c1 la guía de YouTube de las Cuevas de los Lamentos, c8 su primer día
// en el Diario y c9 su paño de lino en el Mercado; los dos últimos se escriben con sus datos.
(() => {
  const now = Date.now();
  const H = 3600e3;
  const ctx = window.__CTX || {};
  const money = (c) => {
    const g = Math.floor(c / 10000);
    const s = Math.floor((c % 10000) / 100);
    const k = c % 100;
    return [g && `${g} gold`, s && `${s} silver`, k && `${k} copper`].filter(Boolean).join(' ') || '0 copper';
  };
  const km = (m) => `${(m / 1000).toFixed(1)} km`;

  const first = ctx.huellas?.days?.[0];
  const linen = ctx._demo?.linen;
  const has = (ctx.details?.items || []).find((i) => i.id === 2589);

  const chats = [
    {
      id: 'c1',
      title: 'Wailing Caverns video guide',
      updatedAt: now - 0.1 * H,
      messages: [
        { id: 'u1', role: 'user', content: 'Is there a video guide for Wailing Caverns?' },
        {
          id: 'a1',
          role: 'assistant',
          content:
            "Wailing Caverns is the big Horde dungeon in The Barrens, for levels 17 to 24, so keep it for after Silverpine Forest. It's a maze: pick a route and stick to it.\n\n1. The entrance is a cave in the hills southwest of The Crossroads, in The Barrens.\n2. Pick up **Deviate Eradication** from Ebru at the entrance: the Deviates it asks for are all along the main path.\n3. Talk to the Disciple of Naralex at the start: once the four Druids of the Fang are down, he escorts you to wake Naralex.\n\nThis guide shows the whole route without getting lost:\n\nhttps://www.youtube.com/watch?v=aMzMc5UtOQw\n\nEbru is at the cave entrance:\n\n```\n/way #1413 46 35.7 Ebru\n```",
        },
      ],
    },
  ];

  if (first) {
    const [from, to] = first.levels || [];
    const last = first.route[first.route.length - 1];
    chats.push({
      id: 'c8',
      title: 'How did my first day go?',
      updatedAt: now - 0.2 * H,
      messages: [
        { id: 'u8', role: 'user', content: 'How did my first day go?' },
        {
          id: 'a8',
          role: 'assistant',
          content:
            `A great start: from **level ${from} to ${to}** in one evening. You walked **${km(first.total)}**, finished ${first.quests} quests and took down ${first.mobs} mobs.` +
            (first.firsts.length ? ` You started in ${first.firsts[0]} and set foot in ${first.firsts.length} places for the first time` : '') +
            (last ? `, ending the day in ${last.place}.` : '.') +
            (first.deaths ? ` You died ${first.deaths} time${first.deaths === 1 ? '' : 's'}, all of them marked on the map.` : '') +
            '\n\nTo see it again, open the map of the **Journal** panel in big and press ▶: your path draws itself as you went, with every mob and every death at its time.',
        },
      ],
    });
  }

  if (linen && has) {
    const ah = Math.round(linen.price * has.count * 0.95);
    const shop = linen.vendor * has.count;
    chats.push({
      id: 'c9',
      title: `Should I sell my ${linen.name}?`,
      updatedAt: now - 3 * H,
      messages: [
        {
          id: 'u9',
          role: 'user',
          content: `Is it worth selling my ${linen.name}?`,
          attachments: [{ kind: 'item', key: 'market:2589', label: linen.name, quality: 1, icon: 'inv_fabric_linen_01', detail: `${linen.name} (${has.count})` }],
        },
        {
          id: 'a9',
          role: 'assistant',
          content:
            `Yes, at the auction house. It sells for **${money(linen.price)}** each` +
            (linen.prevPrice ? ` (${linen.chg > 0 ? 'up' : 'down'} from ${money(linen.prevPrice)} in the previous scan)` : '') +
            `, and a vendor only pays ${money(linen.vendor)}.\n\n` +
            `With your ${has.count}, that's about **${money(ah)}** at the auction house after the 5% cut, against ${money(shop)} from a vendor. ` +
            `There are ${linen.qty.toLocaleString('en-US')} on sale, so it won't sit there long.\n\n` +
            `Open the **Market** (the coin at the bottom of the right bar) to see its price over the last ${linen.days} days.`,
        },
      ],
    });
  }

  const list = chats.map((c) => ({ createdAt: c.updatedAt, char: ctx.charKey, ...c }));
  localStorage.setItem('arky.chats.v2', JSON.stringify({ conversations: list, activeId: window.__ACTIVE || 'c1' }));
})();

}