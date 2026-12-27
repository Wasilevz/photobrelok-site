// Районы и муниципии Молдовы для адреса Poșta Moldovei (форма заказа не спрашивает район у райцентров, см. cityKind).

export const MD_DISTRICTS: readonly { ro: string; ru: string }[] = [
  { ro: "Anenii Noi", ru: "Новые Анены" },
  { ro: "Basarabeasca", ru: "Бессарабка" },
  { ro: "Bălți", ru: "Бельцы" },
  { ro: "Bender", ru: "Бендеры" },
  { ro: "Briceni", ru: "Бричаны" },
  { ro: "Cahul", ru: "Кагул" },
  { ro: "Cantemir", ru: "Кантемир" },
  { ro: "Călărași", ru: "Кэлэраш" },
  { ro: "Căușeni", ru: "Кэушень" },
  { ro: "Chișinău", ru: "Кишинёв" },
  { ro: "Cimișlia", ru: "Чимишлия" },
  { ro: "Criuleni", ru: "Криуляны" },
  { ro: "Dondușeni", ru: "Дондюшаны" },
  { ro: "Drochia", ru: "Дрокия" },
  { ro: "Dubăsari", ru: "Дубэсарь" },
  { ro: "Edineț", ru: "Единец" },
  { ro: "Fălești", ru: "Фалешты" },
  { ro: "Florești", ru: "Флорешты" },
  { ro: "Glodeni", ru: "Глодяны" },
  { ro: "Hîncești", ru: "Хынчешты" },
  { ro: "Ialoveni", ru: "Яловены" },
  { ro: "Leova", ru: "Леова" },
  { ro: "Nisporeni", ru: "Ниспорены" },
  { ro: "Ocnița", ru: "Окница" },
  { ro: "Orhei", ru: "Оргеев" },
  { ro: "Rezina", ru: "Резина" },
  { ro: "Rîșcani", ru: "Рышканы" },
  { ro: "Sîngerei", ru: "Сынжерей" },
  { ro: "Soroca", ru: "Сорока" },
  { ro: "Stînga Nistrului", ru: "Левобережье Днестра" },
  { ro: "Strășeni", ru: "Страшены" },
  { ro: "Șoldănești", ru: "Шолданешты" },
  { ro: "Ștefan Vodă", ru: "Штефан-Водэ" },
  { ro: "Taraclia", ru: "Тараклия" },
  { ro: "Telenești", ru: "Теленешты" },
  { ro: "Tiraspol", ru: "Тирасполь" },
  { ro: "UTA Găgăuzia", ru: "АТО Гагаузия" },
  { ro: "Ungheni", ru: "Унгены" },
];

/** «Кишинев», «chisinau», «Рышканы » → одно и то же написание без регистра, диакритики и ё. */
function plain(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}]+/gu, " ").trim();
}

// Это регионы, а не города: по ним район не подставляем.
const NOT_CITIES = ["Stînga Nistrului", "UTA Găgăuzia"];

const CITY_NAMES = MD_DISTRICTS.filter((x) => !NOT_CITIES.includes(x.ro)).flatMap((x) => [plain(x.ro), plain(x.ru)]);

/**
 * Нужно ли спрашивать район: center — райцентр или муниципий, район называется так же;
 * maybe — пока похоже на начало такого города («Киш…»); other — село или небольшой город, район нужен.
 */
export function cityKind(city: string): "center" | "maybe" | "other" {
  const key = plain(city);
  if (CITY_NAMES.includes(key)) return "center";
  return CITY_NAMES.some((n) => n.startsWith(key)) ? "maybe" : "other";
}
