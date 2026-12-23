export const groups = [
  [
    "Headsets",
    "Jamoaviy o‘yinlar uchun yumshoq quloq yostiqchalari va egiluvchan mikrofonli quloqchin",
    "Drayver",
    "40 mm|45 mm|48 mm|50 mm|53 mm",
    "Echo",
  ],
  [
    "Controllers",
    "Kompyuterda poyga va sport o‘yinlari uchun ikkita analog stik va triggerli geympad",
    "Vibratsiya",
    "Dual|Dual|HD|HD|Adaptive",
    "Vector",
  ],
  [
    "Keyboards",
    "Matn yozish va tezkor buyruqlar uchun ixcham mexanik klaviatura",
    "Switch",
    "Red|Brown|Blue|Silver|Silent Red",
    "Pulse",
  ],
  [
    "Mouse",
    "Aniq nishonga olish uchun sezgirligi sozlanadigan optik sichqoncha",
    "DPI",
    "6400|8000|12000|16000|26000",
    "Glide",
  ],
  [
    "Microphones",
    "Strim, podkast va suhbat uchun ovoz darajasi sozlanadigan stol mikrofoni",
    "Namuna olish",
    "44.1 kHz|48 kHz|48 kHz|96 kHz|192 kHz",
    "Studio",
  ],
  [
    "Speakers",
    "Monitor yoniga joylash uchun ikkita ixcham stereo karnaydan iborat to‘plam",
    "Quvvat",
    "6 W|10 W|16 W|24 W|40 W",
    "Duo",
  ],
  [
    "Gaming Accessories",
    "Sichqoncha harakatini silliqlashtiruvchi, sirpanmas rezina asosli gilamcha",
    "O‘lcham",
    "300×240 mm|400×300 mm|600×350 mm|800×350 mm|900×400 mm",
    "Surface",
  ],
  [
    "Webcams",
    "Videoqo‘ng‘iroq va jonli efir uchun monitor ustiga mahkamlanadigan kamera",
    "Video",
    "720p 30fps|1080p 30fps|1080p 60fps|1440p 30fps|4K 30fps",
    "Focus",
  ],
];
export const brands = ["Nexora", "Voltline", "Kyrotek", "Arclume", "Orvex"];
export const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-");
export const products = groups.flatMap(
  ([category, about, key, values, series], i) =>
    brands.map((brand, j) => {
      const name =
        brand +
        " " +
        series +
        " " +
        ["Core", "Air", "Plus", "Pro", "Max"][j] +
        " " +
        (i + 1) +
        "0" +
        (j + 1);
      const value = values.split("|")[j],
        price = [39, 35, 55, 19, 49, 45, 12, 32][i] + j * 17;
      const color = ["Moviy", "Marjon", "Laym", "Binafsha", "Oltin"][j],
        material = i === 6 ? "Mikrofibra va rezina" : "Mat ABS";
      return {
        i,
        j,
        category,
        brand,
        name,
        slug: slug(name),
        shortDescription: series + " • " + key + " — " + value + " • " + color,
        description:
          about +
          ". " +
          name +
          " modeli qora asos va " +
          color.toLowerCase() +
          " rangli bezak bilan ishlangan. " +
          key +
          " — " +
          value +
          ". Asosiy material — " +
          material +
          ". Komplektga mahsulot va yo‘riqnoma kiradi. Kafolat muddati 12 oy.",
        specifications: {
          [key]: value,
          Rang: color,
          Material: material,
          Kafolat: "12 oy",
        },
        stock: 5 + i * 3 + j,
        price,
        oldPrice: j % 2 ? null : price + 15,
      };
    }),
);
