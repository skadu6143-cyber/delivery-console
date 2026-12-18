# Delivery Management Console

Live link: https://delivery-console.vercel.app/ · Demo video: https://drive.google.com/file/d/1ePog0SlQH4yDIXoGiQUqDlHNhKYX8ws2/view?usp=sharing

Stack: Express, PostgreSQL, React (Vite), react-leaflet, JWT, bcrypt. Live updates use polling.

## Demo logins
- Admin: admin@demo.com / Admin@123
- Rider: rider1@demo.com / Rider@123 (rider2 to rider10 use the same password)

## Run locally
With Docker: `docker compose up --build`, then open http://localhost:5173.

Without Docker (Node 20+, PostgreSQL; create a database named `delivery`):

    cd backend
    cp .env.example .env     # edit DATABASE_URL and JWT_SECRET
    npm install
    npm run seed             # resets data: 5 stores, 10 riders, 200 orders
    npm run dev

    # second terminal
    cd frontend
    cp .env.example .env
    npm install
    npm run dev

Tests: `cd backend && npm test`

## Deploy
1. Render: create a PostgreSQL database, then a Web Service with root `backend`, build `npm install`, start `npm start`.
2. Set DATABASE_URL (internal URL), JWT_SECRET, CORS_ORIGIN (your frontend URL, no trailing slash).
3. Seed from your laptop: set DATABASE_URL to the external URL and DATABASE_SSL=true in backend/.env, run `npm run seed`.
4. Vercel: root `frontend`, preset Vite, set VITE_API_URL to the Render API URL.

Free Render services sleep when idle, so open the API once and wait before a demo. Rider movement pauses while it sleeps.

## How the rules work
- **Status**: `rules.js` lists allowed moves. `engine.js > move()` updates only if the current status allows it, so steps cannot be skipped, even by two requests at once.
- **Assignment**: the nearest rider to the store with fewer than 2 active orders. A database lock prevents a third order. If all riders are full, the order stays `accepted` and is retried every second.
- **Auto cancel**: `placed` orders older than 2 minutes are cancelled by the server.
- **Movement**: the server moves each rider every second, store first, then customer. A rider finishes a picked-up order before starting the next.

## Demo video checklist
Create an order, accept it, watch auto assign. Accept more than 20 orders to show the 2-order limit (extras wait). Leave one order for 2 minutes. Follow a rider to delivery.
## Demo Video
Watch the full walkthrough (about 4 min): [Demo video](https://drive.google.com/file/d/1ePog0SlQH4yDIXoGiQUqDlHNhKYX8ws2/view?usp=sharing)