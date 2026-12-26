# 3125 Marketplace Backend

Bu loyiha internet do‘konining ma’lumotlarini saqlaydi va buyurtmalarni qabul qiladi. Ishga tushirgach, brauzerda **Swagger** ochiladi. Bu yerda mahsulotlarni ko‘rish, ro‘yxatdan o‘tish va savatga mahsulot qo‘shishni sinab ko‘rasiz. Do‘konning xaridorlar ko‘radigan sahifalari alohida frontend loyihasida yaratiladi.

**Birinchi marta boshlayotgan bo‘lsangiz, 1–5-qadamlarni bajaring.** Kompyuteringizga faqat Docker Desktop o‘rnatasiz. Git, Node.js va PostgreSQL’ni alohida o‘rnatish shart emas.

[Hisob ochish va savatni sinash](#6-hisob-ochish-va-savatni-sinash) · [Keyingi safar ishga tushirish](#7-keyingi-safar-ishga-tushirish) · [Muammolar](#8-xato-chiqsa)

## VS Code va Docker bir vaqtda

VS Code terminalida mahalliy PostgreSQL sozlangan bo‘lsa, `npm run dev` orqali [mahalliy API](http://localhost:4000/) ni oching. Birinchi o‘rnatish uchun [ko‘rsatma](DEVELOPMENT.md)ni o‘qing.

Docker quyidagi qadamlar bilan [4001-portda](http://localhost:4001/) ishlaydi. Mahalliy PostgreSQL 5432-portda, Docker bazasi 5433-portda ishlaydi. Bazalar va yuklangan fayllar alohida saqlanadi. Biridagi o‘zgarishlar ikkinchisiga avtomatik o‘tmaydi.

## 1. Docker Desktop’ni o‘rnating

Docker Desktop loyihani va uning ma’lumotlar bazasini kompyuteringizda birga ishlatadi.

1. [Docker Desktop yuklab olish sahifasini](https://www.docker.com/products/docker-desktop/) oching.
2. **Windows** uchun Windows versiyasini tanlang. **Mac** uchun  → **About This Mac** oynasini oching. M1, M2, M3 yoki boshqa M seriyali chip bo‘lsa **Apple Silicon**, Intel bo‘lsa **Intel** versiyasini tanlang.
3. Yuklangan faylni ochib, o‘rnatishni yakunlang. Windows qayta yuklashni so‘rasa, kompyuterni qayta yoqing.
4. **Docker Desktop** dasturini oching. Dastur ishga tushib, **Engine running** holatiga o‘tishini kuting. Loyiha ishlayotgan paytda Docker Desktop’ni o‘chirmang.

## 2. Loyihani yuklab oling

1. GitHub’da sahifaning yuqorisidagi yashil **Code** tugmasini bosing.
2. **Download ZIP** ni tanlang. [ZIP faylni to‘g‘ridan to‘g‘ri yuklab olish](https://github.com/AnvarMirsaatov/3125-marketplace-backend/archive/refs/heads/main.zip) ham mumkin.
3. Windows’da ZIP ustiga o‘ng tugma bilan bosib **Extract All** ni tanlang. Mac’da ZIP faylni ikki marta bosing.
4. Ochilgan papkaga kiring. **docker-compose.yml**, **Dockerfile**, **package.json** va **scripts** ko‘rinishi kerak. Agar ichida yana bitta papka bo‘lsa, uni ham oching.

> GitHub sahifasi 404 ko‘rsatsa, loyiha uchun ruxsat berilgan hisobga kirganingizni tekshiring. Yopiq repozitoriyga kirish uchun egasidan taklif kerak bo‘ladi.

## 3. Shu papkada terminalni oching

Terminal — buyruqlarni yozib, Enter bosadigan oyna. Quyidagi usullardan kompyuteringizga mosini tanlang.

**Windows**

1. Fayllar ko‘rinib turgan oynaning yuqorisidagi papka manziliga bosing.
2. Manzil o‘rniga `powershell` yozing va **Enter** bosing.
3. Ochilgan oynada `dir` yozib Enter bosing. Ro‘yxatda `docker-compose.yml` bo‘lishi kerak.

**Mac**

1. **Command + Space** bosing, `Terminal` deb yozing va **Enter** bosing.
2. Terminalga `cd` yozing va bir marta bo‘sh joy bosing. Hozircha Enter bosmang.
3. Finder’dan loyiha papkasini terminal oynasiga sudrab tashlang. Papka manzili avtomatik yoziladi. **Enter** bosing.
4. `ls` yozib Enter bosing. Ro‘yxatda `docker-compose.yml` bo‘lishi kerak.

Keyingi buyruqlarni shu oynaga bittadan nusxalang. Har biridan so‘ng **Enter** bosing. Yangi buyruq kiritish qatori paydo bo‘lguncha kuting.

## 4. Loyihani birinchi marta ishga tushiring

Avval Docker ishlayotganini tekshiring.

```sh
docker compose version
```

Versiya raqami chiqsa, davom eting. Internetga ulangan bo‘ling. Birinchi ishga tushirishda kerakli dasturlar yuklanadi.

**A. Bir marta sozlamalar faylini yarating.** Quyidagi buyruq Mac Terminal va Windows PowerShell’da ishlaydi. Uni aynan loyiha papkasida bajaring.

```sh
docker run --rm -v "${PWD}:/app" -w /app node:24-bookworm-slim node scripts/setup.mjs
```

Bu buyruq `.env` nomli fayl yaratadi. Ichida shu kompyuter uchun tasodifiy parollar bor. Buyruq oxirida hech qanday yozuv chiqmasligi odatiy. `EEXIST` va `.env` chiqsa, fayl avval yaratilgan. Uni saqlab qoling va B bosqichiga o‘ting.

**B. Ma’lumotlar bazasi va backendni birga yoqing.**

```sh
docker compose up -d --build --wait
```

Birinchi safar bir necha daqiqa ketishi mumkin. Loyiha 8 ta kategoriya, 40 ta mahsulot va 120 ta namunaviy rasmni avtomatik tayyorlaydi. Alohida baza ochishingiz shart emas.

**C. Ikkala xizmatni tekshiring.**

```sh
docker compose ps
```

| SERVICE ustuni | STATUS ustunida kutiladigan yozuv | Vazifasi |
| --- | --- | --- |
| db | Up … (healthy) | Ma’lumotlarni saqlaydi |
| backend | Up … (healthy) | Brauzerdan kelgan so‘rovlarga javob beradi |

`starting` chiqsa, biroz kutib oxirgi buyruqni takrorlang. Ikkalasi ham `healthy` bo‘lsa, terminalni yopishingiz mumkin.

## 5. Brauzerda tekshiring

Loyiha ishlayotgan kompyuterda quyidagi havolalarni oching. `localhost` o‘zingizning kompyuteringizni anglatadi.

| Havola | Nima ko‘rinadi? |
| --- | --- |
| [Swagger’ni ochish](http://localhost:4001/) | USEEFFECT API sarlavhasi va rangli tugmalar |
| [Mahsulotlarning 1-sahifasi](http://localhost:4001/api/v1/products?page=1) | Birinchi 10 ta mahsulot |
| [Mahsulotlarning 2-sahifasi](http://localhost:4001/api/v1/products?page=2) | Keyingi 10 ta mahsulot |
| [Kategoriyalar](http://localhost:4001/api/v1/categories) | 8 ta kategoriya |

Mahsulot havolasida qavslar va inglizcha maydonlar chiqishi odatiy. Bu ma’lumot formati **JSON** deb ataladi. Yangi bazada `"success": true`, `"totalItems": 40` va `"totalPages": 4` ko‘rinsa, loyiha ishlayapti.

**Swagger’da birinchi mashq.** [Swagger](http://localhost:4001/api/docs) → **products** → **GET /products** → **Try it out** ni bosing. `category` maydoniga `headsets` yozing. **Execute** ni bosing. Pastdagi **Server response** qismida `200` va quloqchinlar ro‘yxati chiqadi. Mahsulotdagi `mainImage` manzilini yangi oynada ochsangiz, rasmini ko‘rasiz.

## 6. Hisob ochish va savatni sinash

Mahsulotlarni ko‘rish uchun login kerak emas. Savatga qo‘shish, like bosish va buyurtma berish uchun hisobga kiring.

### Ro‘yxatdan o‘tish

Swagger’da **auth → POST /auth/register → Try it out** ni bosing. **Request body** maydonidagi matnni to‘liq o‘chirib, quyidagi namunani joylang. Ism, email va ikkala parolni o‘zingizga moslang. Mashq uchun boshqa joyda ishlatmaydigan parol tanlang.

```json
{
  "fullName": "Ali Valiyev",
  "email": "ali@example.com",
  "password": "MashqUchun_3125",
  "confirmPassword": "MashqUchun_3125"
}
```

**Execute** ni bosing. `201` hisob yaratilganini bildiradi. `409` chiqsa, bu email avval ro‘yxatdan o‘tgan. O‘sha hisobga kiring yoki boshqa email tanlang.

### Hisobga kirish

1. **POST /auth/login → Try it out** ni bosing.
2. Quyidagi namunaga ro‘yxatdan o‘tishda ishlatgan email va parolingizni kiriting.

```json
{
  "email": "ali@example.com",
  "password": "MashqUchun_3125"
}
```

3. **Execute** ni bosing. **Response body** ichidan `accessToken` ni toping. Uning yonidagi uzun matnni qo‘shtirnoqlarsiz nusxalang. Bu vaqtinchalik kirish kaliti.
4. Sahifa tepasidagi **Authorize** tugmasini bosing. **bearer** bo‘limiga faqat kalitni joylang. Oldiga `Bearer` yozmang. **Authorize → Close** ni bosing.
5. **GET /auth/me → Try it out → Execute** orqali ismingizni tekshiring. Kalit odatda 15 daqiqa amal qiladi. Muddati tugasa, qayta login qilib yangi kalitni qo‘ying.

### Savatga mahsulot qo‘shish

1. **GET /products** so‘rovini bajaring. Birinchi mahsulotning `id` qiymatini nusxalang. `categoryId` yoki `brandId` boshqa ma’lumotlarni bildiradi.
2. **cart → POST /cart/items → Try it out** ni oching. Quyidagi matnda `BU_YERGA_ID` o‘rniga nusxalangan qiymatni qo‘ying. Qo‘shtirnoqlarni qoldiring.

```json
{
  "productId": "BU_YERGA_ID",
  "quantity": 1
}
```

3. **Execute** ni bosing. **GET /cart → Try it out → Execute** orqali savatdagi mahsulot va narxni ko‘ring.

**Admin bo‘lib kirish.** Loyiha papkasidagi `.env` faylini matn muharririda oching. Mac’da yashirin fayllarni ko‘rsatish uchun Finder’da **Command + Shift + .** bosing. Windows’da **View → Show → Hidden items** ni tanlang. `ADMIN_EMAIL=` va `ADMIN_PASSWORD=` dan keyingi qiymatlarni login oynasiga kiriting. `.env.example` faqat namuna. Haqiqiy `.env` faylini, parolni yoki tokenni boshqalarga yubormang.

## 7. Keyingi safar ishga tushirish

Kompyuter qayta yoqilganda Docker Desktop’ni oching. Avvalgi loyiha papkasida terminalni ochib, quyidagini bajaring.

```sh
docker compose up -d --wait
```

Ishingiz tugagach, ikkala xizmatni to‘xtatish uchun quyidagi buyruq yetarli.

```sh
docker compose stop
```

Mahsulotlar va hisoblar saqlanadi. Har safar ZIP yuklash yoki yangi parol yaratish kerak emas. Papka nomi va `.env` faylini saqlang. **`docker compose down -v` buyrug‘ini ishlatmang** — u saqlangan baza va rasmlarni o‘chiradi.

## 8. Xato chiqsa

| Nima chiqdi? | Nima qilish kerak? |
| --- | --- |
| `docker: command not found` yoki `docker is not recognized` | Docker Desktop o‘rnatilganini tekshiring. Uni ochib, terminalni qaytadan oching. |
| `Cannot connect to the Docker daemon` | Docker Desktop’da **Engine running** holatini kuting. |
| `no configuration file provided` yoki `Cannot find module ...setup.mjs` | 3-qadamga qayting. Terminal aynan `docker-compose.yml` bor papkada ochilishi kerak. |
| `POSTGRES_PASSWORD` yoki `.env not found` | 4-qadamdagi A buyrug‘ini bajaring. |
| `P1001: Can't reach database server at db:5432` | 4-qadamdagi B buyrug‘i bilan ikkala xizmatni birga yoqing. `--no-deps` qo‘shmang. Eski xatolardan keyin `USEEFFECT listening on 4000` yozilgan bo‘lsa, 5-qadamni tekshiring. |
| `port is already allocated` | 4001 yoki 5433 portini boshqa dastur band qilgan. Loyiha boshqa papkadan ishga tushirilgan bo‘lsa, avval o‘sha nusxani to‘xtating. |
| `localhost` ochilmayapti | `docker compose ps` bilan ikkala xizmatni tekshiring. Brauzerga aynan `http://localhost:4001/api/docs` yozing. |
| `401` yoki `403` | 401 bo‘lsa qayta login qiling. 403 bo‘lsa, tanlangan amal uchun hisobingizda ruxsat borligini tekshiring. |
| `422` | Javobdagi `errors` qismida qaysi maydon noto‘g‘ri yozilganini ko‘ring. |

Muammo qolsa, oxirgi xabarlarni ko‘ring.

```sh
docker compose logs --tail=30 db backend
```

Yordam so‘raganda xato matnini yuboring. Undagi maxfiy ma’lumotlarni oldindan yashiring.

## Dasturchilar uchun

- [77 ta API amali va kirish huquqlari](API.md)
- [Frontendni ulash, testlar va server sozlamalari](DEVELOPMENT.md)
- [OpenAPI 3.1 fayli](openapi.json)
- [Ma’lumotlar bazasi modellari](prisma/schema.prisma)

Frontend uchun asosiy manzil — `http://localhost:4001/api/v1`. Har bir kompyuterda alohida baza yaratiladi. Buyurtmalar mahalliy saqlanadi, haqiqiy to‘lov olinmaydi.
