# Etapa 1: Build
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Etapa 2: Producción (Multi-stage build)
FROM node:20-alpine
WORKDIR /app

# Seteamos el entorno a producción
ENV NODE_ENV=production

# Copiamos solo lo necesario desde la etapa de build
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules

# No correr como root para tener menor riesgo 
USER node

# Exponemos el puerto de Fastify
EXPOSE 3000

CMD ["node", "dist/index.js"]
