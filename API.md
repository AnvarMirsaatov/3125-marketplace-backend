# USEEFFECT API

Base URL: `/api/v1`. JSON schemas and parameters are in [openapi.json](openapi.json).

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | guest | Create a customer account |
| POST | `/auth/login` | guest | Sign in and set refresh cookie |
| POST | `/auth/refresh` | cookie | Rotate a refresh session |
| POST | `/auth/logout` | cookie | Revoke current refresh cookie |
| GET | `/auth/me` | user | Show current account |
| POST | `/auth/forgot-password` | guest | Send single use reset link |
| POST | `/auth/reset-password` | guest | Consume reset link and revoke sessions |
| PATCH | `/auth/change-password` | user | Change password and sign out everywhere |
| GET | `/products` | guest | Browse /products (10 per page) |
| GET | `/categories/{slug}/products` | guest | Browse /categories/:slug/products (10 per page) |
| GET | `/admin/products` | admin | Browse /admin/products (10 per page) |
| POST | `/admin/products` | admin | Create product then upload images |
| GET | `/likes` | user | Browse /likes (10 per page) |
| GET | `/bookmarks` | user | Browse /bookmarks (10 per page) |
| GET | `/products/{id}/related` | guest | Other products in category |
| GET | `/products/{slug}` | guest | Product gallery, specifications and recommendations |
| GET | `/categories` | guest | Active categories |
| GET | `/categories/{slug}` | guest | Category by slug |
| GET | `/brands` | guest | Active brands |
| PUT | `/likes/{productId}` | user | put likes |
| DELETE | `/likes/{productId}` | user | delete likes |
| PUT | `/bookmarks/{productId}` | user | put bookmarks |
| DELETE | `/bookmarks/{productId}` | user | delete bookmarks |
| GET | `/products/{id}/reviews` | guest | Verified buyer reviews |
| POST | `/products/{id}/reviews` | user | Review a delivered product |
| PATCH | `/reviews/{id}` | user | Edit own review |
| DELETE | `/reviews/{id}` | user | Remove review |
| DELETE | `/admin/reviews/{id}` | admin | Remove review |
| GET | `/users/me` | user | My profile |
| PATCH | `/users/me` | user | Edit profile |
| GET | `/users/me/counters` | user | Header counters |
| GET | `/addresses` | user | My delivery addresses |
| POST | `/addresses` | user | Save address and optionally make default |
| PATCH | `/addresses/{id}` | user | Save address and optionally make default |
| DELETE | `/addresses/{id}` | user | Delete own address |
| GET | `/notifications` | user | Inbox |
| GET | `/notifications/unread-count` | user | Unread count |
| PATCH | `/notifications/read-all` | user | Mark all read |
| PATCH | `/notifications/{id}/read` | user | Mark one read |
| DELETE | `/notifications/{id}` | user | Delete own notification |
| GET | `/cart` | user | Cart with available totals |
| DELETE | `/cart` | user | Clear cart |
| POST | `/cart/items` | user | Increment cart quantity |
| PATCH | `/cart/items/{id}` | user | Set cart item quantity |
| DELETE | `/cart/items/{id}` | user | Remove cart item |
| POST | `/orders/checkout` | user | Order the full cart, reuse key on retry |
| PATCH | `/orders/{id}/cancel` | user | Cancel pending or confirmed order |
| PATCH | `/admin/orders/{id}/status` | admin | Advance order or cancel |
| GET | `/admin/orders` | admin | Order history |
| GET | `/admin/orders/{id}` | admin | Order with purchase snapshots |
| GET | `/orders` | user | Order history |
| GET | `/orders/{id}` | user | Order with purchase snapshots |
| GET | `/admin/categories` | admin | List /admin/categories |
| POST | `/admin/categories` | admin | Create /admin/categories |
| GET | `/admin/categories/{id}` | admin | Get /admin/categories |
| PATCH | `/admin/categories/{id}` | admin | Edit /admin/categories |
| DELETE | `/admin/categories/{id}` | admin | Delete only when unused |
| GET | `/admin/brands` | admin | List /admin/brands |
| POST | `/admin/brands` | admin | Create /admin/brands |
| GET | `/admin/brands/{id}` | admin | Get /admin/brands |
| PATCH | `/admin/brands/{id}` | admin | Edit /admin/brands |
| DELETE | `/admin/brands/{id}` | admin | Delete only when unused |
| GET | `/admin/products/{id}` | admin | Inspect product |
| PATCH | `/admin/products/{id}` | admin | Edit price, availability or specifications |
| DELETE | `/admin/products/{id}` | admin | Archive product |
| GET | `/admin/users` | admin | Search accounts |
| GET | `/admin/users/{id}` | admin | Account details |
| PATCH | `/admin/users/{id}/role` | admin | Change role and invalidate sessions |
| PATCH | `/admin/users/{id}/status` | admin | Change status and invalidate sessions |
| GET | `/admin/dashboard` | admin | Sales, inventory and account metrics |
| GET | `/admin/dashboard/chart` | admin | UTC orders and paid revenue |
| POST | `/users/me/avatar` | user | Upload avatar |
| DELETE | `/users/me/avatar` | user | Clear avatar |
| POST | `/admin/products/{id}/images` | admin | Upload up to six images |
| PATCH | `/admin/products/{id}/images` | admin | All image IDs in display order and main image |
| PUT | `/admin/products/{id}/images/{imageId}` | admin | Replace image using one images field |
| DELETE | `/admin/products/{id}/images/{imageId}` | admin | Remove image and promote next main |
