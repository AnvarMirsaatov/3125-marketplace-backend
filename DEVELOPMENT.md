# USEEFFECT backend

Node.js 24, Express 5, TypeScript strict, Prisma 7 va PostgreSQL 16 asosidagi do‘kon API’si. Valyuta USD. Katalog, profil, like, bookmark, savat, buyurtma, bildirishnomalar, sharhlar va admin boshqaruvi mavjud. Frontend bu papkaga kiritilmagan.

- [77 ta API amali](API.md)
- [OpenAPI 3.1 JSON](openapi.json) — query, path, body, muvaffaqiyatli javob va xatolar sxemalari.
- [Prisma modellari](prisma/schema.prisma) va [SQL migratsiyasi](prisma/migrations/001_init/migration.sql)
- [So‘rovlar va test misollari](tests/scenarios.mjs)

## VS Code terminalida ishga tushirish

Node.js 24 va PostgreSQL 16 kerak. useeffect va useeffect_test nomli alohida bazalar hamda ularga kiruvchi rol yarating yoki faqat db konteynerini ishga tushiring. Yangi PostgreSQL volume uchun scripts/init.sql test bazasini yaratadi.

```sh
# .env hali mavjud bo‘lmasa, avval npm run setup ni bajaring.
# DATABASE_URL va TEST_DATABASE_URL ni mahalliy PostgreSQL hisobiga moslang.
npm install
npm run migrate
npm run seed
npm run dev
```

Mahalliy PostgreSQL uchun 5432-portni ishlating. Faqat bazani Docker’da ishlatish uchun `docker compose up -d --wait db` ni bajaring va ikkala URL’da localhost:5433 ni ishlating. To‘liq Docker rejimida `docker compose up -d --build --wait` API’ni 4001-portda ishga tushiradi. Docker portlarini .env orqali DOCKER_PORT va DOCKER_DB_PORT bilan o‘zgartirish mumkin. Tashqi domen uchun DOCKER_PUBLIC_BASE_URL ni belgilang.

Internet mavjud muhitda npm install orqali lockfile yarating va keyingi o‘rnatishlar uchun saqlang. Prisma client avtomatik generatsiya qilinadi. Model o‘zgarsa npm run generate buyrug‘ini bajaring. Portni o‘zgartirsangiz PUBLIC_BASE_URL ni ham moslang. CORS_ORIGINS vergul bilan ajratilgan frontend originlari, FRONTEND_URL esa parol tiklash sahifasining asosiy manzili. JWT davomiyligi s/m/h/d birliklarida beriladi.

## Login va frontend

Development admin uchun .env dagi ADMIN_EMAIL va ADMIN_PASSWORD, xaridor uchun TEST_EMAIL va TEST_PASSWORD ishlatiladi. Swagger’da POST /auth/login ga email va password yuboring. Authorize maydoniga data.accessToken qiymatini kiriting. Admin route’lar uchun ADMIN roli shart. Register faqat USER yaratadi, keyin alohida login qiling.

```ts
const base = 'http://localhost:4000/api/v1'
let accessToken = ''
async function api(path: string, method = 'GET', body?: unknown, key?: string) {
  const res = await fetch(base + path, {
    method, credentials: 'include',
    headers: {
      ...(body ? {'Content-Type': 'application/json'} : {}),
      ...(accessToken ? {Authorization: 'Bearer ' + accessToken} : {}),
      ...(key ? {'Idempotency-Key': key} : {}),
      'X-CSRF': '1'
    },
    body: body ? JSON.stringify(body) : undefined
  })
  const result = await res.json()
  if (!res.ok) throw Object.assign(new Error(result.message), {status: res.status, result})
  return result
}
async function login(email: string, password: string) {
  accessToken = (await api('/auth/login', 'POST', {email, password})).data.accessToken
}
async function restore() {
  accessToken = (await api('/auth/refresh', 'POST')).data.accessToken
}
async function logout() {
  await api('/auth/logout', 'POST')
  accessToken = ''
}
```

Access tokenni xotirada saqlang. Refresh cookie HttpOnly, SameSite=Strict, production’da Secure. Frontend va API bir sayt doirasida bo‘lsin. Browser Origin yuboradi, refresh va logout uchun ruxsat etilgan Origin va X-CSRF qiymati 1 bo‘lishi shart. Bir vaqtda bitta refresh so‘rovi yuboring. 401 bo‘lsa refresh orqali bir marta qayta urinib ko‘ring, u ham 401 qaytarsa Login Modalni oching. 403 ruxsat yetishmasligini, 409 ziddiyatni, 422 noto‘g‘ri maydonlarni bildiradi. Logout refresh sessiyasini bekor qiladi, oldin olingan access token 15 daqiqagacha amal qilishi mumkin. Parol, rol yoki blok holati o‘zgarishi barcha eski tokenlarni bekor qiladi.

- GET /products?page=1&category=headsets&brand=nexora&sort=price_asc. Qidiruv uchun search, name, minPrice, maxPrice, minRating, inStock, discount. Tartiblar newest, oldest, popular, rating_desc, price_asc va price_desc. Brand va category slug oladi. Sahifa 10 tagacha, pagination yuqori darajada. Product detail slug, amallar UUID bilan ishlaydi. Narxlar Decimal satrlar.
- PUT va DELETE /likes/{productId} hamda /bookmarks/{productId}. Keyin GET /users/me/counters qiymatlarini yangilang.
- POST /cart/items uchun productId va quantity, PATCH /cart/items/{id} uchun savat elementi ID va quantity. Mavjud bo‘lmagan elementni olib tashlamaguncha checkout rad etiladi.
- POST /orders/checkout uchun customerName, phone, deliveryAddress, paymentMethod qiymati CASH. Har bir yangi buyurtmaga crypto.randomUUID() yarating va uni api funksiyasining key parametriga bering. Tarmoq xatosida aynan shu kalitni takrorlang. Barcha savat birga rasmiylashtiriladi. Yetkazish narxi 0, to‘lov UNPAID. Provayder ulanmagan. Click yoki Payme uchun kelgusida imzolangan webhook, takroriy hodisalarni tekshirish va qaytarish jarayoni kerak.
- PENDING → CONFIRMED → PROCESSING → SHIPPED → DELIVERED. PENDING yoki CONFIRMED buyurtmani bekor qilish mumkin. Sharh faqat yetkazilgan mahsulotga beriladi. Bildirishnomalarni GET /notifications?unread=true orqali yangilang.
- Rasm uchun FormData ishlating. Avatar maydoni avatar, mahsulot maydoni images. Bir so‘rovga 6 tagacha PNG, WebP yoki JPEG. Har biri standart 5 MiB gacha. Content-Type ni brauzer belgilaydi. PATCH images orqali ids va mainId yuboring. API rasmni WebP formatiga o‘tkazadi. Eski URL buyurtma tarixida saqlanishi uchun fayllar darhol diskdan o‘chirilmaydi. Ishlab chiqarishda foydalanilmayotgan fayllarni tozalash siyosati kerak.
- POST /auth/forgot-password uchun email yuboring. Development rejimida .mail ichiga vaqtinchalik havola yoziladi. Docker ichida /app/.mail. Faqat lokal ko‘ring. Frontend /reset-password sahifasi fragmentdagi tokenni o‘qib POST /auth/reset-password ga token, password va confirmPassword yuboradi. Havola 15 daqiqa, bir martalik.

## Tekshirish

```sh
npm run lint
npm run build
npm run docs
npm run test:offline
npm test
npm run verify
```

test:offline yangi PGlite instansiyasiga migratsiya SQL’ini qo‘llaydi, seed’ni ikki marta bajaradi va Express’ga jarayon ichida HTTP so‘rovlarini yuboradi. Bu test tarmoq porti ochmaydi, bitta DB ulanishi bilan ishlaydi. npm test Vitest va Supertest orqali PostgreSQL test bazasida ishlaydi, serverni alohida ishga tushirish shart emas. TEST_DATABASE_URL boshqa bazaga ishora qilishi, nomi _test bilan tugashi kerak. Bo‘sh, faqat sinov uchun ajratilgan bazadan foydalaning. Sinovlar ma’lumotlarni reset qilmaydi va test buyurtmalarini saqlab qoladi. npm run verify ishlayotgan serverda 40 ta katalog sahifasini va 120 ta rasm URL’ini tekshiradi. Docker rejimida uni konteyner ichida ishlating.

## Production

```sh
npm run build
npm run migrate
npm run admin
npm start
```

NODE_ENV=production, alohida PostgreSQL ulanishi, kuchli turli JWT secretlari, HTTPS originlari, SMTP_HOST, SMTP_FROM, SMTP_PORT va provayder loginini sozlang. Birinchi adminni yaratish uchun ADMIN_EMAIL va noyob ADMIN_PASSWORD ni vaqtinchalik muhitga kiriting, so‘ng olib tashlang. npm run admin faqat faol admin bo‘lmaganda yangi hisob ochadi. Production seed avtomatik bajarilmaydi. Qo‘lda seed katalogni qo‘shadi, development hisoblarini yaratmaydi. Swagger va yuklangan fayllarga kirish siyosatini, HTTPS proksini, zaxira nusxalarni va monitoringni deploydan oldin sozlang. Rate limit bir jarayon xotirasida saqlanadi. Bir nechta instansiyaga o‘tilsa umumiy limit va fayl omborini ulang.
