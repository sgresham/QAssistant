FROM node:24-alpine

WORKDIR /app

# Install dependencies first to leverage Docker cache
COPY package.json package-lock.json* ./
# RUN npm ci --only=production
RUN npm install
# Copy source code
COPY . .

# Set environment variable for port (default 3000)
ENV PORT=3000

EXPOSE 3000

# Start the application
CMD ["node", "src/index.js"]
