// Все настройки в одном месте. JS лежит в src/, модели .glb — в папках models*/ (пути считаются от index.html).
export const CONFIG = {
  world: {
    tile: 20,          // дорожный модуль 20×20 м
    block: 80,         // шаг сетки улиц (центр–центр), квартал 60×60 м между дорогами
    blocks: 12,        // 12×12 кварталов = 960×960 м
    sidewalk: 4,       // ширина тротуара внутри квартала
    ringOffset: 500,   // кольцевая трасса (параллельно крайним улицам, вместе — магистраль 40 м)
    bound: 511,        // граница, дальше игрок не проедет
    shoreZ: 562,       // линия берега на юге
    forestSpacing: 13,  // шаг деревьев в лесу за городом (больше = легче)
  },

  // Если соседние дорожные модули выглядят «боком» — поменяй 'z' на 'x'.
  // доп. поворот узла пака (рад), если модель «смотрит» не туда. Фонарь: рука торчит по +X -> на дорогу.
  nodeYaw: { street_lamp: -Math.PI / 2 },

  // Если файла нет, но есть похожий — временно берём его (убери строку, когда появится свой файл).
  fallbacks: { b_hangar: 'b_warehouse' },

  roadStraightAxis: 'z',   // вдоль какой оси проходит прямой модуль в твоём roads_pack.glb
  // Имена узлов city_road_pack.glb (модуль 20×20 м; прямой идёт вдоль Z; T-образный «ножкой» на +Z; поворот соединяет +X и +Z).
  roadNodes: { straight: 'road_straight', cross: 'road_cross_x', t: 'road_cross_t', turn: 'road_turn_90' },

  render: {
    maxPixelRatio: 1.75,
    fogColor: 0xb7cde2, fogNear: 50, fogFar: 125,
    cullDistance: 130,
    exposure: 1.0, fov: 62,
  },

  // Дальность прорисовки (м): пресеты в меню. Туман и отсечение объектов подстраиваются под выбранную.
  drawDistances: [
    { label: 'Близко', d: 90 },
    { label: 'Средне', d: 125 },
    { label: 'Далеко', d: 200 },
  ],
  defaultDrawDistance: 125,

  // Графика: ratio — макс. разрешение, shadow — размер карты теней (0 = выкл), d — дальность.
  graphics: {
    low:    { label: 'Низкая',  ratio: 1.0,  shadow: 0,    d: 90 },
    medium: { label: 'Средняя', ratio: 1.35,  shadow: 512,  d: 125 },
    high:   { label: 'Высокая', ratio: 1.75,  shadow: 1024, d: 200 },
  },

  car: { length: 4.85, paintColor: 0xf5f7fa, fallbackWheelRadius: 0.34 },

  // Какая машина стоит при первом запуске (потом запоминается выбор из меню).
  playerCar: 'car_aston',

  // Машины. file — ключ из files (по умолчанию = ключ машины), length — реальная длина в м (по ней масштабируется модель),
  // yawFix — поворот модели, чтобы нос смотрел в +Z, paint:false — не красить в белый (родные цвета/текстуры),
  // drop — узлы модели, которые убрать (в одном .glb лежат две полицейские машины), rollK — наклон кузова в поворотах.
  // phys — параметры езды (переопределяют physics). Разгон 0–100 км/ч и максималка подобраны по реальным машинам:
  //   accel — м/с² на старте (падает к максималке), maxSpeed — м/с, latAccel — предел поперечного ускорения (сцепление),
  //   brakeDecel — торможение, grip — скорость гашения бокового скольжения, wheelbase — база (влияет на радиус поворота),
  //   yawResponse/steerResponse — «инертность» (тяжёлые машины реагируют медленнее), maxSteer — макс. угол колёс.
  cars: {
    car_m6: {
      paintMask: { h: 0.045, tol: 0.04, ref: 0.8 },
      name: 'BMW M6 E63', info: 'V10, задний привод, дрифт', length: 4.87, yawFix: Math.PI, splitWheels: true, paint: false, rollK: 0.9,
      phys: { mass: 1785, susp: 10.5, drift: true, driftAngle: 0.68, driftResponse: 4.2, driftGrip: 0.85, driftDrag: 0.10, kickTime: 0.55, wheelbase: 2.78, maxSpeed: 69, accel: 7.2, brakeDecel: 20,
        reverseMax: 9, reverseAccel: 5.5, latAccel: 14.5, grip: 10.5, gripHand: 1.2, yawResponse: 11, steerResponse: 11,
        maxSteer: 0.62, coast: 1.5, handDecel: 6 },
    },
    car_m4: {
      paintMask: { h: 0.19, tol: 0.07, ref: 0.7 },
      name: 'BMW M4 Competition', info: 'острый и быстрый, дрифт', length: 4.79, yawFix: Math.PI / 2, splitWheels: true, paint: false, rollK: 0.75,
      phys: { mass: 1725, susp: 12.5, drift: true, driftAngle: 0.55, driftResponse: 5.0, driftGrip: 0.95, driftDrag: 0.09, kickTime: 0.8, wheelbase: 2.86, maxSpeed: 80, accel: 8.8, brakeDecel: 22,
        reverseMax: 9, reverseAccel: 6, latAccel: 16, grip: 11.5, gripHand: 1.2, yawResponse: 13, steerResponse: 12,
        maxSteer: 0.62, coast: 1.4, handDecel: 6.5 },
    },
    car_aston: {
      paintMask: { h: 0.61, tol: 0.09, ref: 0.75 },
      name: 'Aston Martin Vanquish', info: 'быстрый спорткар', length: 4.72, yawFix: 0, splitWheels: true, paint: false, rollK: 0.8,
      phys: { mass: 1740, susp: 11, drift: true, driftAngle: 0.48, driftResponse: 3.6, driftGrip: 0.90, driftDrag: 0.12, kickTime: 1.0, wheelbase: 2.91, maxSpeed: 70, accel: 7.5, brakeDecel: 20, reverseMax: 9, reverseAccel: 5.5,
        latAccel: 15, grip: 11, gripHand: 1.2, yawResponse: 12, steerResponse: 11, maxSteer: 0.6, coast: 1.4, handDecel: 7 },
    },
    car_porsche: {
      paintMask: { white: true, ref: 0.85 },
      name: 'Porsche Cayenne Coupé', info: 'быстрый, тяжёлый', length: 4.93, yawFix: Math.PI / 2, splitWheels: true, paint: false, rollK: 1.0,  // длинная ось по X
      phys: { mass: 2435, susp: 10, rearGrip: 4, drift: false, wheelbase: 2.9, maxSpeed: 62, accel: 6.1, brakeDecel: 19, reverseMax: 8.5, reverseAccel: 5,
        latAccel: 13, grip: 10, gripHand: 1.2, yawResponse: 10, steerResponse: 10, maxSteer: 0.58, coast: 1.5, handDecel: 7 },
    },
    car_police1: {
      paintMask: { h: 0.62, tol: 0.09, ref: 0.35 },
      name: 'Полиция Ford Explorer 1', info: 'динамичный внедорожник', file: 'car_police', drop: ['Object_3'],
      length: 5.05, yawFix: Math.PI, splitWheels: true, paint: false, rollK: 1.2,
      phys: { mass: 2200, susp: 8.5, rearGrip: 4, drift: false, wheelbase: 3.0, maxSpeed: 52, accel: 5.2, brakeDecel: 17, reverseMax: 8, reverseAccel: 4.5,
        latAccel: 11.5, grip: 9.5, gripHand: 1.1, yawResponse: 9, steerResponse: 9, maxSteer: 0.58, coast: 1.6, handDecel: 6.5 },
    },
    car_police2: {
      paintMask: { h: 0.62, tol: 0.09, ref: 0.35 },
      name: 'Полиция Ford Explorer 2', info: 'динамичный внедорожник', file: 'car_police', drop: ['Object_2'],
      length: 5.05, yawFix: Math.PI, splitWheels: true, paint: false, rollK: 1.2,
      phys: { mass: 2260, susp: 8.2, rearGrip: 4, drift: false, wheelbase: 3.0, maxSpeed: 50, accel: 5.0, brakeDecel: 17, reverseMax: 8, reverseAccel: 4.5,
        latAccel: 11, grip: 9.2, gripHand: 1.1, yawResponse: 9, steerResponse: 9, maxSteer: 0.58, coast: 1.6, handDecel: 6.5 },
    },
    car_raptor: {
      paintMaterials: ['Material.012'],
      name: 'Ford Raptor', info: 'пикап, мощный и тяжёлый', length: 5.89, yawFix: Math.PI, splitWheels: true, paint: false, rollK: 1.5,
      phys: { mass: 2580, susp: 7, rearGrip: 5, drift: false, wheelbase: 3.7, maxSpeed: 46, accel: 6.2, brakeDecel: 15, reverseMax: 7.5, reverseAccel: 4.5,
        latAccel: 9.5, grip: 8.5, gripHand: 1.0, yawResponse: 7, steerResponse: 7.5, maxSteer: 0.52, coast: 1.7, handDecel: 6 },
    },
    car_ambulance: {
      name: 'Скорая 1', info: 'медленная и грузная', length: 6.0, yawFix: 0, paint: false, rollK: 2.1,
      phys: { mass: 4100, susp: 6, rearGrip: 5, drift: false, wheelbase: 3.6, maxSpeed: 32, accel: 3.0, brakeDecel: 10.5, reverseMax: 6.5, reverseAccel: 3,
        latAccel: 6.5, grip: 7, gripHand: 0.9, yawResponse: 5.5, steerResponse: 6, maxSteer: 0.48, coast: 1.9, handDecel: 5 },
    },
    car_ambulance2: {
      paintMask: { white: true, ref: 0.85 },
      name: 'Скорая 2', info: 'медленная и грузная', file: 'car_ambulance2', length: 5.8, yawFix: Math.PI, splitWheels: true, paint: false, rollK: 2.1,
      phys: { mass: 3900, susp: 6.2, rearGrip: 5, drift: false, wheelbase: 3.5, maxSpeed: 34, accel: 3.3, brakeDecel: 11.5, reverseMax: 6.5, reverseAccel: 3.2,
        latAccel: 7, grip: 7, gripHand: 0.9, yawResponse: 6, steerResponse: 6.5, maxSteer: 0.5, coast: 1.9, handDecel: 5 },
    },
  },

  // Подгонка размера моделей при загрузке (в метрах): height — целевая высота, maxXZ — макс. сторона основания.
  fit: {
    b_federation:  { maxXZ: 44 },   // исходник 175×363×104 м
    b_supermarket: { maxXZ: 48 },   // исходник 56×13×46 м, в квартал 52 м не влезал
    b_cottage_b:   { maxXZ: 24 },   // исходник 28×9×30 м
    b_apartment_a: { height: 45 },  // исходник 29×63×24 м
    b_apartment_b: { height: 36 },  // исходник 38×52×34 м
  },

  // Гипермаркет: у модели есть своя парковка (асфальт спереди, ось +Z — к улице). Раньше коллайдер закрывал весь участок,
  // и заехать было нельзя. Теперь твёрдое — только само здание, тамбур, пристройка и стойки тележек.
  // Координаты в метрах ИСХОДНОЙ модели (центр габарита = 0, +Z = фасад); масштаб берётся из размера после fit.
  buildingSolids: {
    b_supermarket: {
      ref: [56, 46],                                       // исходные X×Z модели
      boxes: [[-26.2, -23, 26.2, 4.2], [-8.4, 4.2, 8.4, 8.4], [18.2, 4.2, 25.7, 8.5]],
      circles: [[-25, 13.7], [-19.5, 13.7], [-14, 13.7], [-8.6, 13.7], [8.6, 13.7], [13.7, 13.7], [19.5, 13.7], [25, 13.7]],
      circleR: 0.5,
      lowerAsphalt: 0.3,                                   // исходная толщина асфальта модели: опускаем здание, чтобы парковка была вровень с двором
    },
  },

  // Реальные стены зданий (замерены по моделям на высоте кузова). [x0, z0, x1, z1] в долях габарита:
  // -0.5…0.5 от центра, +Z = фасад. Здания без записи (b_cottage_b — участок с забором) — по габариту.
  buildingWalls: {
    b_hospital: [[-0.5, -0.46, 0.384, 0.267]],   // только корпус: крыльцо и подъезд свободны
    b_federation: [[-0.486, -0.237, -0.08, 0.467], [0.0, -0.467, 0.482, 0.367], [-0.08, -0.112, 0.0, 0.242]],
    b_office_a: [[-0.49, -0.468, 0.486, 0.294]],
    b_office_b: [[-0.468, -0.448, 0.454, 0.335]],
    b_apartment_a: [[-0.5, -0.492, 0.482, 0.426]],
    b_apartment_b: [[-0.479, -0.479, -0.157, -0.117], [-0.482, -0.121, -0.203, 0.347], [-0.056, -0.483, 0.049, -0.117], [0.049, -0.479, 0.475, 0.351], [-0.423, 0.347, -0.294, 0.495]],
    b_police: [[-0.454, -0.43, 0.447, 0.333], [-0.395, 0.333, -0.213, 0.488]],
    b_tuning: [[-0.5, -0.501, 0.437, 0.429]],
    b_cottage: [[-0.454, -0.288, -0.203, 0.283], [-0.203, -0.359, 0.465, 0.207]],
    b_warehouse: [[-0.503, -0.514, 0.402, 0.482]],
  },

  // Заход машины в море: насколько далеко, глубина и предел скорости в воде.
  water: { reach: 40, slope: 0.07, maxDepth: 0.9, maxSpeed: 7 },

  physics: {
    // запасные значения; у каждой машины свои — см. cars[].phys
    wheelbase: 2.9, maxSpeed: 42, accel: 6, brakeDecel: 30,
    reverseMax: 8, reverseAccel: 5, drag: 0.00005, rolling: 0.25, coast: 1.6, handDecel: 6,
    maxSteer: 0.6, latAccel: 12, steerResponse: 9,
    yawResponse: 10, maxYaw: 2.2, handYawBoost: 0.55,
    grip: 9.5, gripHand: 1.1, slipThreshold: 0.42, slipGripFactor: 0.35,
    driftSpeedMin: 6, restitution: 0.25,
  },

  // ключ -> путь к .glb (папки models*/). Нет файла — ставится цветная заглушка, игра не падает.
  // Если у тебя есть файлы, которых тут нет, — пришли их имена, добавлю.
  files: {
    // паки
    roads:            'modelsRoad/city_road_pack.glb',
    road_props:       'modelsCityDekor/road_props_pack.glb',
    nature_park:      'modelsCityDekor/nature_park_pack.glb',
    city_yard:        'modelsCityDekor/city_yard_pack.glb',
    industrial_beach: 'modelsCityDekor/industrial_beach_pack.glb',
    // здания (имена — как у тебя в папках models*/, пробелы и скобки можно оставлять)
    b_federation:  'modelsDomGorodMnkw/Federation (3).glb',
    b_supermarket: 'modelsSpecZdanie/mega_mart.glb',
    b_tuning:      'modelsSpecZdanie/tuning_center.glb',
    tuning_yard:   'modelsDopTerrySpec/tuning_yard_fence.glb',
    garage:        'models_interierWnutri/garage_interior.glb',
    b_cottage:     'modelsChastnyDom/cottage.glb',
    b_cottage_b:   'modelsChastnyDom/Cottage_v2 (1).glb',
    b_office_a:    'modelsDomGorodMnkw/skyscraper.glb',
    b_office_b:    'modelsDomGorodMnkw/skyscraper1.glb',
    b_apartment_a: 'modelsDomGorodMnkw/dom_mnkw.glb',
    b_apartment_b: 'modelsDomGorodMnkw/highrise_complex (1).glb',
    b_police:      'modelsSpecZdanie/police_station.glb',
    b_warehouse:   'modelsSpecZdanie/warehouse.glb',
    // b_hangar: своего файла нет — см. fallbacks (временно склад)
    // машины
    car_ambulance: 'modelsCar/ambulance_wheels.glb',
    car_ambulance2: 'modelsCar/harpurs_ferry_ambulance_service.glb',
    car_police:    'modelsCar/ford_explorer_police_interceptor.glb',   // в одном файле две машины (Object_2 и Object_3)
    car_raptor:    'modelsCar/lowpoly_ford_raptor.glb',
    traffic:      'modelsCar/traffic.glb',
    car_m6:       'modelsCar/bmw_m6_e63.glb',
    car_m4:       'modelsCar/bmw_m4_competition_2021.glb',
    car_aston:     'modelsCar/aston_martin_vanquish_2012.glb',
    car_porsche:   'modelsCar/porsche_cayenne_e-_hybrid_coupe_2024.glb',
  },

  // размеры заглушек [x, y, z] в метрах (pivot по низу, центр по XZ)
  placeholderSizes: {
    road_straight: [20, 0.05, 20], road_cross: [20, 0.05, 20],
    street_lamp: [0.5, 6.5, 1.2], traffic_light: [0.6, 5, 0.6], bus_stop: [4, 3, 1.5],
    road_signs: [0.4, 3, 0.2], road_barrier: [3, 1, 0.6],
    prop_tree_leaf: [4, 8, 4], prop_tree_pine: [3.5, 10, 3.5], prop_bush_hedge: [3, 1.1, 1],
    prop_lamp_park: [0.5, 4, 0.5], prop_bench_bin: [2, 1, 1],
    prop_dumpster_wheel: [2, 1.5, 1.2], prop_electro_box: [1, 1.6, 0.8],
    prop_flowerbed_concrete: [2.5, 0.7, 1], prop_hydrant_manhole: [0.5, 0.8, 0.5],
    prop_billboard_large: [8, 8, 0.8],
    prop_fence_po2: [4, 2, 0.25], prop_cargo_container: [12, 2.6, 2.4],
    prop_barrel_pallet: [1.4, 1.2, 1.2], prop_beach_umbrella: [2.5, 2.4, 2.5],
    prop_beach_lounger: [0.8, 0.6, 2],
    b_federation: [24, 90, 24], b_supermarket: [36, 8, 28], b_tuning: [22, 7, 18],
    b_cottage: [11, 6, 9], b_cottage_b: [10, 5.5, 9],
    b_office_a: [22, 45, 22], b_office_b: [26, 30, 20],
    b_apartment_a: [30, 28, 14], b_apartment_b: [24, 35, 14],
    b_hangar: [30, 10, 40], b_warehouse: [40, 8, 25], b_police: [27, 16, 19],
  },
};

// Машины из пака traffic.glb: [id, имя, длина м, база м, кг, км/ч, разгон, тормоза, сцепление, дрифт]
const TRAFFIC = [
  ['bmw4', 'BMW 4 Series', 4.64, 2.82, 1600, 250, 7.4, 21, 15, 1],
  ['silverado', 'Chevrolet Silverado', 5.5, 3.55, 2400, 180, 5.0, 15, 9.5, 0],
  ['clio', 'Renault Clio', 4.2, 2.72, 1100, 180, 4.6, 19, 12.5, 0],
  ['cruze', 'Chevrolet Cruze', 4.6, 2.76, 1400, 195, 4.9, 19, 12.5, 0],
  ['e150', 'Ford E150', 5.5, 3.42, 2500, 160, 3.8, 13, 8, 0],
  ['excursion', 'Ford Excursion', 5.6, 3.45, 3200, 165, 4.0, 13, 8, 0],
  ['f150', 'Ford F150', 5.6, 3.57, 2300, 185, 5.8, 15, 9.5, 0],
  ['transit', 'Ford Transit Connect', 4.5, 2.84, 1550, 165, 4.0, 16, 10, 0],
  ['freelander', 'LR Freelander 2', 4.5, 2.69, 1800, 190, 5.2, 17, 11, 0],
  ['golf7', 'VW Golf VII', 4.3, 2.75, 1300, 215, 6.0, 20, 13.5, 0],
  ['ceed', 'Kia Ceed', 4.4, 2.76, 1300, 195, 5.0, 19, 12.5, 0],
  ['mazda2', 'Mazda 2', 4.1, 2.63, 1050, 175, 4.5, 19, 13, 0],
  ['mazda3', 'Mazda 3', 4.5, 2.67, 1350, 205, 5.6, 20, 13, 0],
  ['sprinter', 'MB Sprinter', 5.9, 3.68, 2600, 155, 3.4, 13, 7.5, 0],
  ['octavia', 'Skoda Octavia Combi', 4.6, 2.73, 1350, 210, 5.4, 20, 12.5, 0],
  ['amarok', 'VW Amarok', 5.2, 3.04, 2150, 180, 5.0, 15, 10, 0],
];
for (const [id, name, length, wheelbase, mass, kmh, accel, brake, lat, drift] of TRAFFIC) {
  const k = Math.min(1, lat / 13);   // чем слабее сцепление, тем «ленивее» машина
  CONFIG.cars[`car_${id}`] = {
    name, info: drift ? 'дрифт' : mass > 2000 ? 'тяжёлая' : 'городская', file: 'traffic', node: id, length, yawFix: 0,
    paint: false, paintTex: true, rollK: Math.max(0.7, mass / 1600),
    phys: { mass, wheelbase, maxSpeed: kmh / 3.6, accel, brakeDecel: brake, latAccel: lat, drift: !!drift,
      susp: 15 - mass / 350, grip: 6 + 5 * k, gripHand: 1.1, rearGrip: mass > 2000 ? 4.5 : undefined,
      yawResponse: 4 + 8 * k, steerResponse: 5 + 6 * k, maxSteer: mass > 2400 ? 0.52 : 0.6,
      reverseMax: 8, reverseAccel: accel * 0.75, coast: 1.5, handDecel: 6.5,
      ...(drift ? { driftAngle: 0.52, driftResponse: 4.6, driftGrip: 0.93, driftDrag: 0.1, kickTime: 0.8 } : {}) },
  };
  if (CONFIG.cars[`car_${id}`].phys.rearGrip === undefined) delete CONFIG.cars[`car_${id}`].phys.rearGrip;
}

CONFIG.cars.car_scania = {
  name: 'Scania — дальнобойная фура', info: 'тяжёлая, долго разгоняется и тормозит', file: 'traffic', node: 'scania',
  length: 16.5, yawFix: 0, paint: false, paintTex: true, rollK: 1.8, hoodZ: 0.51, hoodY: 2.7,
  phys: { mass: 18000, susp: 5, rearGrip: 5, drift: false, wheelbase: 3.8, maxSpeed: 25, accel: 1.8, brakeDecel: 7,
    reverseMax: 3.5, reverseAccel: 1.2, latAccel: 4, grip: 8, gripHand: 1, yawResponse: 3, steerResponse: 3.5,
    maxSteer: 0.6, coast: 1.2, handDecel: 4 },
};
