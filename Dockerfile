FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG VITE_STRIPE_PUBLISHABLE_KEY
RUN node -e 'if (!/^pk_test_[A-Za-z0-9]+$/.test(process.env.VITE_STRIPE_PUBLISHABLE_KEY || "")) throw new Error("Expected Stripe test publishable key in dashboard build")'
RUN npm run build
RUN node -e 'const fs = require("node:fs"); const dir = "dist/assets"; if (!fs.readdirSync(dir).filter(name => name.endsWith(".js")).some(name => fs.readFileSync(dir + "/" + name, "utf8").includes(process.env.VITE_STRIPE_PUBLISHABLE_KEY))) throw new Error("Stripe test publishable key missing from dashboard assets")'

FROM caddy:2-alpine
COPY --from=build /app/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile
