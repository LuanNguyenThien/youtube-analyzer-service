# Use Node.js 20 instead of 18
FROM node:20-slim

# Install system dependencies
RUN apt-get update && apt-get install -y \
    wget \
    gnupg \
    ca-certificates \
    curl \
    unzip \
    --no-install-recommends

# Install Google Chrome
RUN wget -q -O - https://dl-ssl.google.com/linux/linux_signing_key.pub | apt-key add - \
    && sh -c 'echo "deb [arch=amd64] http://dl.google.com/linux/chrome/deb/ stable main" >> /etc/apt/sources.list.d/google.list' \
    && apt-get update \
    && apt-get install -y google-chrome-stable fonts-ipafont-gothic fonts-wqy-zenhei fonts-thai-tlwg fonts-kacst fonts-freefont-ttf libxss1 \
    --no-install-recommends

# Install FFmpeg
RUN apt-get install -y ffmpeg

# Clean up
RUN rm -rf /var/lib/apt/lists/*

# Create app directory
WORKDIR /usr/src/app

# Create non-root user with home directory and proper permissions
RUN groupadd -r nodeuser && \
    useradd -r -g nodeuser -m -d /home/nodeuser nodeuser && \
    mkdir -p /home/nodeuser/.local/share/applications && \
    mkdir -p /home/nodeuser/.config && \
    chown -R nodeuser:nodeuser /home/nodeuser

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY . .

# Build TypeScript
RUN npm run build

# Create necessary directories and set permissions
RUN mkdir -p uploads results screenshots logs && \
    chown -R nodeuser:nodeuser /usr/src/app

# Set Chrome/Puppeteer environment variables
ENV CHROME_DEVEL_SANDBOX=/usr/bin/google-chrome-stable
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable
ENV HOME=/home/nodeuser

# Switch to non-root user
USER nodeuser

# Expose port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD curl -f http://localhost:8080/health || exit 1

# Start the application
CMD ["npm", "start"]