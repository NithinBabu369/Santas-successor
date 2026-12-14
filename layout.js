export const altar={x:2,z:-8}, gate=-24, throne={x:0,z:-49,r:3.25};
export const relicNames=['Star of Bethlehem','Bell of Yuletide','Evergreen Crown'], relicIcons=['✦','♢','♛'], relicColors=[0xffcf65,0x9de1ff,0xa6efaf];
export const relicRegions=[
 {id:'enchanted-forest',relicIndex:0,name:'Enchanted Forest Glade',label:'ENCHANTED FOREST GLADE',x:-48,z:28,color:0x3ee89c},
 {id:'frozen-caves',relicIndex:1,name:'Frozen Relic Valley',label:'FROZEN RELIC VALLEY',x:48,z:28,color:0x5ce1ff},
 {id:'candy-cane-mountains',relicIndex:2,name:'Gingerbread Highlands',label:'GINGERBREAD HIGHLANDS',x:0,z:76,color:0xff6ca8}
];
export const relicGuardSites=[
 {relicIndex:0,boss:{name:'Glade Warden',x:-51,z:25},minion:{name:'Thornling',x:-45,z:31}},
 {relicIndex:1,boss:{name:'Frostbound Sentinel',x:51,z:25},minion:{name:'Ice Imp',x:45,z:31}},
 {relicIndex:2,boss:{name:'Gingerbread Golem',x:-3,z:80},minion:{name:'Peppermint Sprite',x:5,z:71}}
];
export const gateWardenSpawn={x:0,z:-17.8};
export const relicSites=relicRegions.map(({x,z})=>[x,z]);
export const itemSites=[[-6,3,'cocoa'],[7,-4,'shield'],[-8,-8,'ward'],[7,-36,'cocoa'],[-7,-43,'shield']];
export const itemNames={cocoa:'Hot Cocoa Flask',shield:'Mistletoe Shield Orb',ward:'Krampus Ward Lantern'};
export const heroNames=['Frost Vanguard','North Pole Scout','Nutcracker Guard'];