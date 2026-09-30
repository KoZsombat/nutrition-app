FROM node:24.8-alpine
WORKDIR /app
COPY package*.json .
RUN npm ci
COPY . .
EXPOSE 3000
CMD [ "npm", "run", "dev" ]
