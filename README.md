# Route Generator

Веб‑приложение для генерации прогулочных маршрутов на карте на основе выбранных мест и ограничений пользователя.
Проект состоит из клиента и сервера, использует теорию графов для построения маршрута и визуализирует результат на OpenStreetMap.

## Возможности

* Выбор стартовой точки (клик по карте или поиск адреса)
* Генерация маршрута с использованием минимального остовного дерева (MST) и DFS‑обхода
* Интерактивная карта (OpenStreetMap)
* Гибкие настройки маршрута:
  * максимальная дистанция
  * длительность прогулки
  * типы мест
  * максимальное количество остановок
* Сохранение маршрутов в БД
* Просмотр и удаление сохранённых маршрутов

## Технологический стек

### Frontend

* React
* TypeScript
* Vite
* OpenStreetMap

### Backend

* Node.js
* TypeScript
* PostgreSQL
* Express

## Архитектура проекта

```
route_generator/
├── client/       
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── styles/
│   │   └── types/
│   └── vite.config.ts
│
├── server/        
│   ├── src/
│   │   ├── lib/        
│   │   ├── routes/     
│   │   ├── services/   
│   │   └── scripts/    
│   └── sql/            
│
└── README.md
```

## Требования

* Node.js **18+**
* PostgreSQL **13+**

## Настройка базы данных

Создай базу данных:

```bash
createdb route_generator_db
```

В папке `server`:

```bash
cp .env.example .env
npm install
npm run db:init
npm run db:seed
```

## Запуск проекта

### Сервер

```bash
cd server
npm run dev
```

Сервер будет доступен по адресу:

```
http://localhost:4000
```

### Клиент

```bash
cd client
npm install
npm run dev
```

Открой в браузере:

```
http://localhost:5173
```

## Как пользоваться

1. Выбери стартовую точку:
   * клик по карте или
   * поиск адреса (OSM)
2. Укажи параметры маршрута:
   * максимальную дистанцию
   * длительность прогулки
   * типы мест
   * максимум остановок
3. Нажми «Сгенерировать»
4. При необходимости нажми «Сохранить маршрут»

## API (кратко)

* `GET /api/health`
* `GET /api/places?types=park,culture&q=cathedral&limit=200`
* `POST /api/places`
* `POST /api/routes/generate`
* `POST /api/routes`
* `GET /api/routes`
* `GET /api/routes/:id`
* `DELETE /api/routes/:id`

## Алгоритм построения маршрута

Файл: `server/src/lib/graph.ts`

1. Берём стартовую точку и подходящие места из БД
2. Считаем расстояния между точками
3. Строим минимальное остовное дерево (Prim)
4. Выполняем DFS preorder‑обход дерева — получаем порядок посещения
5. Обрезаем маршрут под ограничения:

   * `maxDistanceKm`
   * `durationMin`

