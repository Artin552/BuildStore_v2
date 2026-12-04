# Карта проекта BuildStore

Какой файл за что отвечает и как части проекта связаны между собой.
Подробный план перехода на React и справочник API — в [REACT_MIGRATION.md](REACT_MIGRATION.md).

## 1. Общая схема

```mermaid
flowchart LR
    U["Браузер пользователя"]

    subgraph CLIENT["client/ — React + TypeScript"]
        PAGES["pages/<br/>страницы сайта"]
        COMP["components/<br/>общие куски страниц"]
        CTX["context/<br/>вход, корзина, тема"]
        HOOKS["hooks/<br/>useFetch, useListParams"]
        API["api/<br/>запросы к серверу"]
        PAGES --> COMP
        PAGES --> CTX
        PAGES --> HOOKS
        HOOKS --> API
        CTX --> API
    end

    subgraph BACKEND["backend/ — Node.js + Express"]
        SERVER["server.js<br/>защита, лимиты, маршруты"]
        ROUTES["routes/<br/>auth, listings, orders, admin"]
        ROLES["routes/roles.js<br/>проверка прав, журнал"]
        DBJS["db.js<br/>подключение к базе"]
        SERVER --> ROUTES
        ROUTES --> ROLES
        ROUTES --> DBJS
        ROLES --> DBJS
    end

    DB[("PostgreSQL<br/>база buildstore")]
    FILES[("uploads/<br/>картинки и документы")]

    U -- "страницы" --> PAGES
    API -- "fetch /api/..." --> SERVER
    DBJS --> DB
    ROUTES --> FILES
```

**Как идёт запрос на примере журнала действий:**
`AdminAudit.tsx` → `useFetch` → `fetchAudit()` в `api/admin.ts` → `apiFetchList()` в `api/client.ts` → сервер `GET /api/admin/audit` → `server.js` → `routes/admin.js` (проверка прав через `roles.js`) → `db.js` → таблица `audit_log` → ответ обратно до таблицы на странице.

**Два способа открыть сайт:**

| Адрес | Что показывает | Когда использовать |
|---|---|---|
| `http://127.0.0.1:5173` | Vite показывает свежий код из `client/src`, запросы `/api` пересылает на :4000 | пока пишешь код (`npm run dev` в `client/`) |
| `http://127.0.0.1:4000` | Express отдаёт готовую сборку из `client/dist` | после `npm run build`, так сайт работает на сервере |

## 2. Бэкенд — `backend/`

| Файл | За что отвечает |
|---|---|
| `server.js` | Главный файл сервера. Подключает защиту (helmet, CSP), лимиты запросов, раздаёт React-сборку, старый фронтенд и `uploads/`, подключает маршруты `/api/...`, адрес проверки `/api/health` |
| `db.js` | Подключение к PostgreSQL. Сам создаёт таблицы при запуске (`initDatabase`) и превращает `?` в запросах в `$1, $2` |
| `routes/auth.js` | Аккаунт: регистрация, вход, «забыли пароль», сброс пароля, аватар, «кто я» (`/me`) |
| `routes/listings.js` | Объявления: список с фильтрами и поиском, один товар, добавление, изменение, удаление. Здесь же **единый список категорий** `CATEGORIES` |
| `routes/orders.js` | Заказы: оформить, мои заказы, один заказ, отмена. Цену берёт из базы, а не от клиента |
| `routes/admin.js` | Админка: сводка, заявки организаций и их документы, модерация объявлений, пользователи (роль, блокировка), журнал действий |
| `routes/roles.js` | Проверка прав: `requireStaff` (модератор или админ), `requireAdmin`, `requireNotBlocked`. Функция `audit()` записывает действие в журнал |
| `package.json` | Список библиотек бэкенда |
| `.env` | Пароли и настройки базы. **Не в git, никому не показывать** |
| `POSTGRESQL_SETUP.md` | Как установить и настроить PostgreSQL |

### Таблицы базы данных (создаются в `db.js`)

| Таблица | Что хранит |
|---|---|
| `users` | Пользователи: e-mail, хеш пароля, имя, тип (частное лицо / организация), роль, статус |
| `organizations` | Данные организаций: название, ИНН, ОГРН, документы, решение модератора |
| `listings` | Объявления: название, цена, категория, картинка, сертификат, статус модерации |
| `orders` | Заказы: покупатель, сумма, статус |
| `order_items` | Позиции заказа: какой товар, сколько, по какой цене |
| `audit_log` | Журнал действий админов и модераторов |

### Адреса API

| Начало адреса | Файл | Примеры |
|---|---|---|
| `/api/health` | `server.js` | проверка, что сервер и база работают |
| `/api/auth/...` | `routes/auth.js` | `POST /register`, `POST /login`, `GET /me`, `POST /avatar` |
| `/api/listings/...` | `routes/listings.js` | `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` |
| `/api/orders/...` | `routes/orders.js` | `POST /`, `GET /`, `GET /:id`, `PATCH /:id` |
| `/api/admin/...` | `routes/admin.js` | `GET /summary`, `GET /organizations`, `POST /listings/:id/moderate`, `GET /audit` |

## 3. Новый фронтенд — `client/` (React + TypeScript)

### Настройки и вход

| Файл | За что отвечает |
|---|---|
| `index.html` | Пустая HTML-страница с `<div id="root">`, внутри которого React рисует весь сайт |
| `public/theme-init.js` | Включает сохранённую тему до загрузки React, чтобы не было белой вспышки |
| `vite.config.ts` | Настройки Vite: порт 5173 и пересылка `/api` и `/uploads` на сервер :4000 |
| `tsconfig.json` | Настройки проверки TypeScript |
| `package.json` | Библиотеки и команды: `npm run dev`, `npm run build`, `npm run typecheck` |
| `src/main.tsx` | Точка входа: запускает React и оборачивает сайт в контексты (вход, корзина, тема) |
| `src/App.tsx` | Таблица маршрутов: какой адрес какую страницу показывает и кого туда пускать |

### `src/api/` — общение с сервером

| Файл | За что отвечает |
|---|---|
| `client.ts` | **Единственное место, где сайт обращается к серверу.** Добавляет токен входа, таймаут, превращает ошибку сервера в понятный текст, читает `X-Total-Count` |
| `types.ts` | Описание того, что присылает сервер: `Listing`, `User`, `Order`, `AuditEntry` и другие. TypeScript по ним ловит опечатки |
| `auth.ts` | Запросы аккаунта: вход, регистрация, профиль, аватар |
| `listings.ts` | Запросы объявлений |
| `orders.ts` | Запросы заказов |
| `admin.ts` | Запросы админки, включая `fetchAudit`. Здесь же `ADMIN_PER_PAGE = 20` |

### `src/context/` — общие данные для всего сайта

| Файл | За что отвечает |
|---|---|
| `AuthContext.tsx` | Кто сейчас вошёл: гость, вошедший пользователь или «ещё проверяем» |
| `CartContext.tsx` | Корзина: хранится в `localStorage`, формат тот же, что в старом сайте |
| `ThemeContext.tsx` | Тема оформления: светлая, тёмная или как в системе |

### `src/hooks/` — готовое поведение для страниц

| Файл | За что отвечает |
|---|---|
| `useFetch.ts` | Загрузка данных: «загрузка / готово / ошибка», кнопка «Повторить», отмена старого запроса |
| `useListParams.ts` | Номер страницы и фильтры в адресе (`?page=2`). `useClampPage` возвращает на последнюю страницу, если номер слишком большой |
| `useDocumentTitle.ts` | Текст на вкладке браузера |

### `src/utils/` — вспомогательные функции

| Файл | За что отвечает |
|---|---|
| `format.ts` | Цены (`21 900 ₽`), даты (`formatDate`, `formatDateTime`), слова после чисел («1 товар», «5 товаров») |
| `files.ts` | Проверка файлов перед отправкой: размер и настоящий тип по первым байтам |

### `src/components/` — куски, из которых собраны страницы

| Файл | За что отвечает |
|---|---|
| `Layout.tsx` | Каркас каждой страницы: шапка, содержимое, футер |
| `Header.tsx` | Шапка: логотип, меню (на телефоне — бургер), тема, вход, корзина со счётчиком |
| `Footer.tsx` | Футер: ссылки и текущий год |
| `ProtectedRoute.tsx` | Пускает только вошедших (или только сотрудников и админов), гостя отправляет на вход |
| `GuestRoute.tsx` | Страницы только для гостей (вход, регистрация). Вошедшего отправляет дальше |
| `ListingCard.tsx` | Карточка товара в списках |
| `ListingImage.tsx` | Картинка товара с заглушкой, если файла нет |
| `SellerBadges.tsx` | Пометки «Частный продавец» / «Организация «…»» и наличие сертификата |
| `EmptyState.tsx` | Блок «Загрузка…», «Ничего не найдено» или «Ошибка» |
| `Notice.tsx` | Цветная плашка с сообщением |
| `Pagination.tsx` | Кнопки «Предыдущая / Следующая» |
| `TextField.tsx` | Поле формы с подписью, подсказкой, ошибкой и кнопкой «показать пароль» |
| `ReasonDialog.tsx` | Окно «Причина», когда модератор отклоняет заявку или снимает объявление |
| `ThemeSwitch.tsx` | Три кнопки выбора темы |
| `Icons.tsx` | SVG-иконки сайта |

### `src/pages/` — страницы сайта

| Адрес | Файл | Что на странице | Кто видит |
|---|---|---|---|
| `/` | `HomePage.tsx` | Баннер с поиском, категории, свежие товары | все |
| `/catalog` | `CatalogPage.tsx` | Каталог с фильтрами, поиском и страницами | все |
| `/product/:id` | `ProductPage.tsx` | Товар: фото, цена, продавец, сертификат, «В корзину» | все |
| `/cart` | `CartPage.tsx` | Корзина и оформление заказа | все (заказ — после входа) |
| `/contacts` | `ContactsPage.tsx` | Контакты | все |
| `/privacy` | `PrivacyPage.tsx` | Политика обработки данных | все |
| `/login` | `LoginPage.tsx` | Вход | гости |
| `/register` | `RegisterPage.tsx` | Регистрация частного лица или организации | гости |
| `/forgot` | `ForgotPage.tsx` | «Забыли пароль» | гости |
| `/reset` | `ResetPage.tsx` | Новый пароль по коду из письма | гости |
| `/account` | `AccountPage.tsx` | Личный кабинет: профиль, аватар, статус организации | вошедшие |
| `/orders` | `OrdersPage.tsx` | Мои заказы и отмена | вошедшие |
| `/my-listings` | `MyListingsPage.tsx` | Мои объявления и их статус | вошедшие |
| `/listings/new`, `/listings/:id/edit` | `ListingFormPage.tsx` | Добавление и редактирование объявления | вошедшие |
| любой другой | `NotFoundPage.tsx` | Страница 404 | все |

### `src/pages/admin/` — админ-панель

| Адрес | Файл | Что на странице | Кто видит |
|---|---|---|---|
| `/admin` (каркас) | `AdminLayout.tsx` | Меню разделов админки | модератор, админ |
| `/admin` | `AdminDashboard.tsx` | Сводка: четыре главных числа | модератор, админ |
| `/admin/organizations` | `AdminOrganizations.tsx` | Заявки организаций и документы | модератор, админ |
| `/admin/listings` | `AdminListings.tsx` | Модерация объявлений | модератор, админ |
| `/admin/users` | `AdminUsers.tsx` | Пользователи: роль, блокировка | только админ |
| `/admin/audit` | `AdminAudit.tsx` | Журнал действий | модератор, админ |

### `src/styles/`

| Файл | За что отвечает |
|---|---|
| `styles.css` | Основные стили. За основу взят старый `frontend/css/styles.css` |
| `app.css` | Дополнения только для React-версии |

## 4. Старый фронтенд — `frontend/` и `index.html`

Чистый HTML, CSS и JS. Работает, пока все страницы не перенесены на React, потом его удалим.

| Файл | За что отвечает |
|---|---|
| `index.html` (в корне) | Старая главная страница |
| `frontend/*.html` | Старые страницы: `auth`, `reg`, `forgot`, `reset`, `listings`, `product`, `cart`, `orders`, `add`, `my-listings`, `dashboard`, `contacts` |
| `frontend/js/api.js` | Общие запросы к серверу (в React это `api/client.ts`) |
| `frontend/js/auth.js` | Вход и токен (в React это `AuthContext.tsx`) |
| `frontend/js/layout.js` | Шапка и футер (в React это `Header.tsx` и `Footer.tsx`) |
| `frontend/js/cart.js`, `cart-page.js` | Корзина (в React это `CartContext.tsx` и `CartPage.tsx`) |
| `frontend/js/theme.js` | Тема (в React это `ThemeContext.tsx`) |
| `frontend/js/search.js` | Поиск в шапке |
| `frontend/js/index.js`, `listings.js`, `product.js`, `orders.js`, `add.js`, `my-listings.js`, `profile.js`, `reg.js` | Логика соответствующих старых страниц |
| `frontend/css/styles.css` | Стили старого сайта |
| `frontend/img/` | Картинки и иконки |

## 5. Проверки, инструменты, документация, деплой

| Файл или папка | За что отвечает |
|---|---|
| `tests/` | Старые проверки API и страниц, запускаются как `node tests/имя.js`. Описание — `tests/README.md` |
| `test-integration.js` | Проверка корзины и заказов |
| `tools/selftest*.js` | Разовая проверка исправлений и уборка тестовых данных после неё |
| `tools/screenshot.js` | Снимки страниц для телефона и компьютера |
| `deploy/` | Настройки для сервера: `nginx.conf`, служба `buildstorenet.service`, пример `.env`, инструкция `DEPLOY.md` |
| `docs/REACT_MIGRATION.md` | План перехода на React и справочник API |
| `docs/PROJECT_MAP.md` | Этот файл |
| `document/` | Документация: архитектура, запуск, руководство пользователя |
| `README.md`, `QUICK_START.md` | Описание проекта и быстрый старт |
| `MIGRATION_POSTGRESQL.md` | Как проект переезжал с SQLite на PostgreSQL |
| `РУКОВОДСТВО_ИСПРАВЛЕНИЙ.md` | Список исправлений старого проекта по этапам |
| `.github/copilot-instructions.md` | Подсказки для помощника в редакторе |
| `.gitignore` | Что не попадает в git: `.env`, `node_modules`, `uploads/`, сборки |
| `uploads/` | Загруженные картинки, аватары и документы. **Не в git** |
