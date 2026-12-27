// assets_manifest.js — реестр всех 3D-ассетов проекта. ИИ: прочитай этот файл ПЕРВЫМ, .glb как текст не открывай.
//
// Правила:
//  * 1 юнит = 1 м, pivot по низу. Модели в паках стоят в ряд по X: при клонировании position.set(0,0,0).
//  * key    — ключ в CONFIG.files; не меняется при переносе и переименовании файлов.
//  * file   — путь в новой структуре; old — прежний путь (оба относительно index.html).
//  * type   — pack: models = отдельные объекты; model/skin: один объект, models = его части (слои материалов).
//  * status — состояние в стабильном городе (архив 8):
//      city          подключён и стоит на карте (отдельные узлы паков проверяет pack_checker.js)
//      game          машины игрока и гаража
//      not_connected файл есть, но городом не загружается
//      only_v13      файла нет в архиве 8, взять из архива 13
//      reserved      NPC и скины: НА КАРТУ ПОКА НЕ ДОБАВЛЯТЬ
//  * Новый .glb: положи в папку по смыслу, имя snake_case без пробелов и скобок, добавь строку сюда.
//
// models/buildings/{downtown,residential,commercial,services,industrial,territories}
// models/interiors   models/decor   models/roads
// models/vehicles/{player,service,traffic}
// models/npc         models/npc/skins   (зарезервировано)

export const ASSETS_MANIFEST = [

  // ---- models/roads/ ----
  { key: 'roads', file: 'modelsRoad/city_road_pack.glb',
    old: 'modelsRoad/city_road_pack.glb',
    type: 'pack', status: 'city',
    models: ["road_straight", "road_crosswalk", "road_cross_x", "road_cross_t", "road_turn_90", "road_curve_45", "road_bridge"] },
  { key: 'parking_set', file: 'modelsRoad/parking_set.glb',
    old: 'modelsRoad/parking_set.glb',
    type: 'pack', status: 'city',
    models: ["asphalt_pad", "concrete_pad", "parking_mall_module", "parking_street_bay"] },

  // ---- models/decor/ ----
  { key: 'road_props', file: 'modelsCityDekor/road_props_pack.glb',
    old: 'modelsCityDekor/road_props_pack.glb',
    type: 'pack', status: 'city',
    models: ["street_lamp", "traffic_light", "bus_stop", "road_signs", "road_barrier"] },
  { key: 'nature_park', file: 'modelsCityDekor/nature_park_pack.glb',
    old: 'modelsCityDekor/nature_park_pack.glb',
    type: 'pack', status: 'city',
    models: ["prop_tree_leaf", "prop_tree_pine", "prop_bush_hedge", "prop_lamp_park", "prop_bench_bin"] },
  { key: 'city_yard', file: 'modelsCityDekor/city_yard_pack.glb',
    old: 'modelsCityDekor/city_yard_pack.glb',
    type: 'pack', status: 'city',
    models: ["prop_dumpster_wheel", "prop_electro_box", "prop_flowerbed_concrete", "prop_hydrant_manhole", "prop_billboard_large"] },
  { key: 'industrial_beach', file: 'modelsCityDekor/industrial_beach_pack.glb',
    old: 'modelsCityDekor/industrial_beach_pack.glb',
    type: 'pack', status: 'city',
    models: ["prop_fence_po2", "prop_cargo_container", "prop_barrel_pallet", "prop_beach_umbrella", "prop_beach_lounger"] },
  { key: 'pier_pack', file: 'modelsDopTerrySpec/pier_pack.glb',
    old: 'modelsDopTerrySpec/pier_pack.glb',
    type: 'pack', status: 'city',
    models: ["pier_platform", "pier_crane"] },

  // ---- models/buildings/territories/ ----
  { key: 'tuning_yard', file: 'modelsDopTerrySpec/tuning_yard_fence.glb',
    old: 'modelsDopTerrySpec/tuning_yard_fence.glb',
    type: 'model', status: 'city',
    models: ["asphalt", "concrete", "metal", "lamp", "white", "yellow", "green"] },
  { key: 'truck_yard', file: 'modelsDopTerrySpec/dalnookruzenie.glb',
    old: 'modelsDopTerrySpec/dalnookruzenie.glb',
    type: 'model', status: 'city',
    models: ["asph", "conc", "white", "yel", "steel", "red", "glass", "black", "lamp", "blue", "green", "wood", "node12"] },

  // ---- models/buildings/downtown/ ----
  { key: 'b_federation', file: 'modelsDomMnkwGorod/Federation (3).glb',
    old: 'modelsDomGorodMnkw/Federation (3).glb',
    type: 'model', status: 'city',
    models: ["glass", "metal", "conc", "core"] },
  { key: 'b_office_a', file: 'modelsDomMnkwGorod/skyscraper.glb',
    old: 'modelsDomGorodMnkw/skyscraper.glb',
    type: 'model', status: 'city',
    models: ["Glass", "WindowsYellow", "WindowsCyan", "Concrete", "Beacon"] },
  { key: 'b_office_b', file: 'modelsDomMnkwGorod/skyscraper1.glb',
    old: 'modelsDomGorodMnkw/skyscraper1.glb',
    type: 'model', status: 'city',
    models: ["glass", "windows", "concrete", "asphalt", "beacon"] },

  // ---- models/buildings/residential/ ----
  { key: 'b_apartment_a', file: 'modelsDomMnkwGorod/dom_mnkw.glb',
    old: 'modelsDomGorodMnkw/dom_mnkw.glb',
    type: 'model', status: 'city',
    models: ["white", "taupe", "dark", "glass", "core"] },
  { key: 'b_apartment_b', file: 'modelsDomMnkwGorod/highrise_complex (1).glb',
    old: 'modelsDomGorodMnkw/highrise_complex (1).glb',
    type: 'model', status: 'city',
    models: ["b", "f", "c", "s", "g", "gl", "r"] },
  { key: 'b_cottage', file: 'modelsChastnyDom/cottage.glb',
    old: 'modelsChastnyDom/cottage.glb',
    type: 'model', status: 'city',
    models: ["brick", "stone", "graphite", "wood", "frame", "glass", "green"] },
  { key: 'b_cottage_b', file: 'modelsChastnyDom/Cottage_v2 (1).glb',
    old: 'modelsChastnyDom/Cottage_v2 (1).glb',
    type: 'model', status: 'city',
    models: ["white", "stone", "wood", "metal", "grass", "glass", "water", "glow", "inner", "roof", "leaf", "cards"] },

  // ---- models/buildings/services/ ----
  { key: 'b_police', file: 'modelsSpecZdanie/police_station.glb',
    old: 'modelsSpecZdanie/police_station.glb',
    type: 'model', status: 'city',
    models: ["concrete", "stone", "dark", "glass", "gray", "sign", "light", "flagA", "flagB", "plant"] },
  { key: 'b_hospital', file: 'modelsSpecZdanie/hospital.glb',
    old: 'modelsSpecZdanie/hospital.glb',
    type: 'model', status: 'city',
    models: ["hospital_paint", "hospital_metal", "hospital_glass", "hospital_glow", "hospital_sign"] },
  { key: 'b_bank', file: 'modelsSpecZdanie/bank.glb',
    old: 'modelsSpecZdanie/bank.glb',
    type: 'model', status: 'city',
    models: ["bank_paint", "bank_metal", "bank_glass", "bank_doorL", "bank_doorR", "bank_sign"] },
  { key: 'gas_pack', file: 'modelsSpecZdanie/gas_station_pack.glb',
    old: 'modelsSpecZdanie/gas_station_pack.glb',
    type: 'pack', status: 'city',
    models: ["gas_station_main", "gas_station_fence"] },

  // ---- models/buildings/commercial/ ----
  { key: 'b_supermarket', file: 'modelsSpecZdanie/mega_mart.glb',
    old: 'modelsSpecZdanie/mega_mart.glb',
    type: 'model', status: 'city',
    models: ["asphalt", "conc", "panel", "metal", "chrome", "accent", "interior", "glass", "glow"] },
  { key: 'b_salon', file: 'modelsSpecZdanie/car_dealership.glb',
    old: 'modelsSpecZdanie/car_dealership.glb',
    type: 'model', status: 'city',
    models: ["body", "roof", "doorL", "doorR"] },
  { key: 'b_skin', file: 'modelsSpecZdanie/skin_shop.glb',
    old: 'modelsSpecZdanie/skin_shop.glb',
    type: 'model', status: 'city',
    models: ["tile", "matte", "glow"] },
  { key: 'b_tuning', file: 'modelsSpecZdanie/tuning_center.glb',
    old: 'modelsSpecZdanie/tuning_center.glb',
    type: 'model', status: 'city',
    models: ["Concrete", "Panels", "PaintedMetal", "Rubber", "Glass", "Emissive"] },

  // ---- models/buildings/industrial/ ----
  { key: 'b_warehouse', file: 'modelsSpecZdanie/SkladDalno.glb',
    old: 'modelsSpecZdanie/SkladDalno.glb',
    type: 'model', status: 'city',
    models: ["w", "g", "r", "n", "h", "p", "sign"] },

  // ---- models/interiors/ ----
  { key: 'garage', file: 'models_interierWnutri/garage_interior.glb',
    old: 'models_interierWnutri/garage_interior.glb',
    type: 'model', status: 'city',
    models: ["floor", "wall", "trim", "dark", "yellow", "steel", "red", "lamp", "glass", "white", "wood", "blue", "rubber"] },
  { key: 'int_salon', file: 'models_interierWnutri/AvtosalonWnutri.glb',
    old: 'models_interierWnutri/AvtosalonWnutri.glb',
    type: 'model', status: 'city',
    models: ["floor", "rings", "walls", "ceiling", "stage", "metal", "desk", "glass", "lights", "light_0", "light_1", "light_2", "light_3", "light_4"] },
  { key: 'int_skin', file: 'models_interierWnutri/skin_shop_interior.glb',
    old: 'models_interierWnutri/skin_shop_interior.zip!skin_shop_interior.glb',
    type: 'model', status: 'city',
    models: ["wall", "floor", "black", "white", "neon", "brass", "cobalt", "coral", "sage", "denim", "wood", "glow", "mirror", "fabric", "front_wall", "front_glass", "front_brass", "front_black", "front_pink", "front_neon", "front_denim", "front_cobalt", "front_white", "front_coral", "ceil_ceil", "ceil_black", "ceil_neon", "ceil_glow", "pink", "sign", "SkinSpawn"] },

  // ---- models/vehicles/player/ ----
  { key: 'car_aston', file: 'modelsCar/aston_martin_vanquish_2012.glb',
    old: 'modelsCar/aston_martin_vanquish_2012.glb',
    type: 'model', status: 'game',
    models: ["Object_2", "Object_3", "Object_4", "Object_5"] },
  { key: 'car_m4', file: 'modelsCar/bmw_m4_competition_2021.glb',
    old: 'modelsCar/bmw_m4_competition_2021.glb',
    type: 'model', status: 'game',
    models: ["Object_2"] },
  { key: 'car_m6', file: 'modelsCar/bmw_m6_e63.glb',
    old: 'modelsCar/bmw_m6_e63.glb',
    type: 'model', status: 'game',
    models: ["Object_2", "Object_3", "Object_4", "Object_5", "Object_6"] },
  { key: 'car_porsche', file: 'modelsCar/porsche_cayenne_e-_hybrid_coupe_2024.glb',
    old: 'modelsCar/porsche_cayenne_e-_hybrid_coupe_2024.glb',
    type: 'model', status: 'game',
    models: ["Object_2"] },
  { key: 'car_raptor', file: 'modelsCar/lowpoly_ford_raptor.glb',
    old: 'modelsCar/lowpoly_ford_raptor.glb',
    type: 'model', status: 'game',
    models: ["Cube_0", "Circle_1", "Circle.002_2", "Cube.001_3", "Cylinder_4", "Cube.002_5", "Circle.001_6", "Circle.003_7", "Circle.004_8", "Plane_9"] },

  // ---- models/vehicles/service/ ----
  { key: 'car_police', file: 'modelsCar/ford_explorer_police_interceptor.glb',
    old: 'modelsCar/ford_explorer_police_interceptor.glb',
    type: 'model', status: 'game',
    models: ["Object_2", "Object_3"] },
  { key: 'car_ambulance', file: 'modelsCar/ambulance_wheels.glb',
    old: 'modelsCar/ambulance_wheels.glb',
    type: 'model', status: 'game',
    models: ["ambulance", "wheel_fl_chrome", "wheel_fl_brake", "wheel_fr_chrome", "wheel_fr_brake", "wheel_rl_chrome", "wheel_rl_brake", "wheel_rr_chrome", "wheel_rr_brake"] },
  { key: 'car_ambulance2', file: 'modelsCar/harpurs_ferry_ambulance_service.glb',
    old: 'modelsCar/harpurs_ferry_ambulance_service.glb',
    type: 'model', status: 'game',
    models: ["Object_2", "Object_3", "Object_4", "Object_5", "Object_6"] },

  // ---- models/vehicles/traffic/ ----
  { key: 'traffic', file: 'modelsCar/traffic.glb',
    old: 'modelsCar/traffic.glb',
    type: 'pack', status: 'game',
    models: ["bmw4", "silverado", "clio", "cruze", "e150", "excursion", "f150", "transit", "freelander", "golf7", "ceed", "mazda2", "mazda3", "sprinter", "scania", "octavia", "amarok"] },

  // ---- models/npc/ ----
  { key: 'npc_pack', file: 'modelsSkin_NpcSkin/npc_pack.glb',
    old: 'modelsSkins_SkinsNpc/npc_pack.glb',
    type: 'pack', status: 'reserved',
    models: ["NPC_Police_Patrol", "NPC_Police_Tactical", "NPC_Cashier", "NPC_Banker", "NPC_Beach_Male", "NPC_Beach_Female", "NPC_Citizen_Casual1", "NPC_Citizen_Casual2", "NPC_Citizen_Sport", "NPC_Citizen_Female1", "NPC_Citizen_Female2"] },

  // ---- models/npc/skins/ ----
  { key: 'skin_custom', file: 'modelsSkin_NpcSkin/skin_custom.glb',
    old: 'modelsSkins_SkinsNpc/skin_custom.glb',
    type: 'skin', status: 'reserved',
    models: ["Torso", "ThighL", "ThighR", "Pelvis_pants", "Pelvis_black"] },
  { key: 'skin_gorilla', file: 'modelsSkin_NpcSkin/skin_gorilla.glb',
    old: 'modelsSkins_SkinsNpc/skin_gorilla.glb',
    type: 'skin', status: 'reserved',
    models: ["Torso", "ThighL", "ThighR", "Pelvis_262222"] },
];

// Необязательно: переключить CONFIG.files на новые пути (вызывать ДО assets.loadAll и ТОЛЬКО после переноса файлов).
export function applyManifestPaths(files) {
  for (const a of ASSETS_MANIFEST) if (a.key in files) files[a.key] = a.file;
}
