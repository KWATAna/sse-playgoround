# SSE Playground

Express + Redis playground for server-sent events (SSE).

## Run with Docker Compose
- `docker compose up --build`
- SSE stream: `curl -N http://localhost:3000/api/episodes/updates`
- Trigger an update: `curl -X POST -H "Content-Type: application/json" -d '{"status":"released","progress":100}' http://localhost:3000/api/episodes/123/update`

## Build the server image
- `docker build -t sse-playground-server:local ./server`
- Run it (expects Redis available at `REDIS_HOST`/`REDIS_PORT`): `docker run --rm -p 3000:3000 --env REDIS_HOST=host.docker.internal --env REDIS_PORT=6379 sse-playground-server:local`

## Run the server directly
- `cd server && npm install`
- Start Redis (example): `docker run --rm -p 6379:6379 redis:7-alpine`
- Start API: `npm start`
- SSE stream: `curl -N http://localhost:3000/api/episodes/updates`
