FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies (including dev for debugging)
RUN npm install

# Copy application code
COPY . .

# Expose port
EXPOSE 3000

# Start with node directly
CMD ["node", "index.js"]