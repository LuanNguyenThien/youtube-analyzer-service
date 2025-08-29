# YouTube Analyzer Service

A comprehensive Node.js TypeScript service that analyzes YouTube videos by extracting audio, generating transcripts with speaker diarization, and analyzing content using AI detection tools.

## Features

- 🎥 **YouTube Video Analysis**: Extract and analyze videos from YouTube URLs
- 📷 **Screenshot Capture**: Uses Puppeteer to verify video playback and capture thumbnails
- 🎵 **Audio Extraction**: Downloads and converts audio using ytdl-core and FFmpeg
- 📝 **Transcription**: ElevenLabs Scribe integration with word-level timestamps and speaker diarization
- 🤖 **AI Detection**: Google Gemini AI integration to analyze content for AI-generated probability
- 🔄 **Async Processing**: Non-blocking analysis with status tracking
- 📊 **REST API**: Clean endpoints for submission and result retrieval
- 🐳 **Docker Ready**: Complete containerization with docker-compose
- ☁️ **GCE Deployment**: Ready for Google Cloud Engine deployment

## Quick Start

### Using Docker Compose (Recommended)

1. Clone the repository:
```bash
git clone <repository-url>
cd youtube-analyzer-service
```

2. Copy environment variables:
```bash
cp .env.example .env
```

3. Configure your API keys in `.env`:
```bash
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
GEMINI_API_KEY=your_gemini_api_key_here
```

4. Start the service:
```bash
docker-compose up
```

The service will be available at `http://localhost:8080`

### Manual Installation

1. **Prerequisites**:
   - Node.js 18+
   - FFmpeg
   - Google Chrome/Chromium

2. **Install dependencies**:
```bash
npm install
```

3. **Build the project**:
```bash
npm run build
```

4. **Start the service**:
```bash
npm start
```

## API Endpoints

### POST /analyze
Submit a YouTube URL for analysis.

**Request:**
```bash
curl -X POST http://localhost:8080/analyze \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.youtube.com/watch?v=VIDEO_ID"}'
```

**Response:**
```json
{
  "message": "Analysis started",
  "analysisId": "uuid-here",
  "status": "processing",
  "resultUrl": "/result/uuid-here"
}
```

### GET /result/:id
Retrieve analysis results.

**Response (Processing):**
```json
{
  "id": "uuid-here",
  "status": "processing",
  "message": "Analysis is still in progress. Please check back later."
}
```

**Response (Completed):**
```json
{
  "id": "uuid-here",
  "status": "completed",
  "url": "https://www.youtube.com/watch?v=VIDEO_ID",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "transcript": {
    "text": "Full transcript text...",
    "language_code": "en",
    "language_probability": 0.95,
    "words": [...],
    "sentences": [
      {
        "text": "Hello everyone",
        "start_time": 0.0,
        "end_time": 2.5,
        "speaker": "speaker_1",
        "ai_probability": 0.15
      }
    ]
  },
  "screenshot": "/screenshots/analysis_screenshot.png"
}
```

### GET /health
Health check endpoint.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `NODE_ENV` | development | Environment mode |
| `PORT` | 8080 | Server port |
| `ELEVENLABS_API_KEY` | - | ElevenLabs API key (required) |
| `GEMINI_API_KEY` | - | Google Gemini AI API key (required) |
| `CORS_ORIGIN` | * | CORS allowed origins |
| `UPLOAD_DIR` | ./uploads | Audio files directory |
| `RESULTS_DIR` | ./results | Analysis results directory |
| `SCREENSHOTS_DIR` | ./screenshots | Screenshots directory |
| `AUDIO_SAMPLE_RATE` | 16000 | Audio sample rate (Hz) |
| `AUDIO_CHANNELS` | 1 | Audio channels (mono) |
| `AUDIO_BITDEPTH` | 16 | Audio bit depth |
| `PUPPETEER_HEADLESS` | new | Run Chrome in headless mode |
| `PUPPETEER_TIMEOUT` | 30000 | Page load timeout (ms) |

## Google Cloud Engine Deployment

### 1. Prepare the VM

Create a Compute Engine instance:
```bash
gcloud compute instances create youtube-analyzer \
  --zone=us-central1-a \
  --machine-type=e2-standard-2 \
  --boot-disk-size=20GB \
  --boot-disk-type=pd-standard \
  --image-family=debian-11 \
  --image-project=debian-cloud \
  --tags=http-server,https-server
```

### 2. Configure Firewall

Allow traffic on port 8080:
```bash
gcloud compute firewall-rules create allow-youtube-analyzer \
  --allow tcp:8080 \
  --source-ranges 0.0.0.0/0 \
  --target-tags http-server \
  --description "Allow YouTube Analyzer Service"
```

### 3. SSH and Deploy

SSH into the instance:
```bash
gcloud compute ssh youtube-analyzer --zone=us-central1-a
```

Install Docker and deploy:
```bash
# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/download/v2.21.0/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Clone and deploy
git clone <your-repo-url>
cd youtube-analyzer-service
cp .env.example .env
# Edit .env with your API keys
docker-compose up -d
```

### 4. SSH Port Forward (Fallback)

For local testing or restricted access:
```bash
gcloud compute ssh youtube-analyzer \
  --zone=us-central1-a \
  --ssh-flag="-L 8080:localhost:8080"
```

Then access the service at `http://localhost:8080`

## Development

### Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build TypeScript to JavaScript
- `npm run start` - Start production server
- `npm run test` - Run tests
- `npm run lint` - Run ESLint

### Project Structure

```
src/
├── index.ts                    # Main application entry
├── config/
│   └── index.ts               # Configuration management
├── middleware/
│   └── errorHandler.ts        # Error handling middleware
├── routes/
│   ├── analyze.ts             # Analysis endpoint
│   └── result.ts              # Results endpoint
├── services/
│   ├── youtubeAnalyzer.ts     # Main analysis orchestrator
│   ├── elevenLabsService.ts   # ElevenLabs integration
│   └── geminiZeroService.ts   # Google Gemini AI integration
└── utils/
    ├── logger.ts              # Winston logger configuration
    └── fileSystem.ts          # File system utilities
```

## Design Decisions

### Architecture
- **Microservice Design**: Single-responsibility service focused on YouTube analysis
- **Async Processing**: Non-blocking analysis with immediate response and polling
- **Stateless**: Results persisted to filesystem for horizontal scaling capability

### Technology Choices
- **TypeScript**: Type safety and better developer experience
- **Express.js**: Lightweight, well-established web framework
- **Puppeteer**: Reliable browser automation for screenshot capture
- **@distube/ytdl-core**: Enhanced YouTube audio extraction library
- **FFmpeg**: Industry standard for audio processing
- **Google Gemini AI**: Advanced AI detection and analysis
- **ElevenLabs Scribe**: High-quality transcription with speaker diarization
- **Winston**: Structured logging with multiple transports

### Security Considerations
- **Input Validation**: URL validation and sanitization
- **Rate Limiting**: Ready for implementation at load balancer level
- **Non-root Container**: Docker container runs as non-privileged user
- **CORS Configuration**: Configurable cross-origin resource sharing
- **API Key Management**: Environment-based secret management

### Scalability
- **Horizontal Scaling**: Stateless design supports multiple instances
- **File Storage**: Local filesystem (ready for S3/GCS migration)
- **Queue Ready**: Architecture supports adding Redis/RabbitMQ for job queues
- **Lazy Loading**: Services initialized only when needed

## Sample Output

### JSON Response
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "completed",
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "timestamp": "2024-01-15T14:30:45.123Z",
  "transcript": {
    "text": "We're no strangers to love, you know the rules and so do I...",
    "language_code": "en",
    "language_probability": 0.98,
    "words": [
      {
        "text": "We're",
        "start": 0.0,
        "end": 0.4,
        "type": "word",
        "speaker_id": "speaker_1",
        "logprob": -0.1
      }
    ],
    "sentences": [
      {
        "text": "We're no strangers to love",
        "start_time": 0.0,
        "end_time": 2.1,
        "speaker": "speaker_1",
        "ai_probability": 0.12
      },
      {
        "text": "you know the rules and so do I",
        "start_time": 2.1,
        "end_time": 4.8,
        "speaker": "speaker_1",
        "ai_probability": 0.08
      }
    ]
  },
  "screenshot": "/screenshots/analysis_550e8400_screenshot.png"
}
```

## AI Detection Features

The service uses Google Gemini AI to analyze transcript sentences for AI-generated content detection:

### Analysis Criteria
- **Human Speech Indicators**: Filler words, hesitations, casual contractions, personal expressions
- **AI-Generated Indicators**: Overly formal language, repetitive structures, generic phrases
- **Speaker-Aware Analysis**: Considers multiple speakers and conversational context
- **Conservative Approach**: Bias towards human speech detection for natural YouTube content

### Probability Scoring
- **0.0-0.3**: Strong human indicators (natural speech patterns)
- **0.3-0.6**: Moderate confidence (could be either)
- **0.6-1.0**: High AI probability (artificial patterns detected)

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Commit changes: `git commit -am 'Add feature'`
4. Push to branch: `git push origin feature-name`
5. Submit a Pull Request

## License

MIT License - see LICENSE file for details.

## Support

For issues and questions:
- Create an issue in this repository
- Check the logs: `docker-compose logs youtube-analyzer`
- Health check: `curl http://localhost:8080/health`

## Troubleshooting

### Common Issues

1. **FFmpeg not found**: Ensure FFmpeg is installed and accessible in PATH
2. **Chrome/Puppeteer issues**: Install Chrome dependencies or use Docker
3. **API key errors**: Verify environment variables are properly loaded
4. **Memory issues**: Increase container memory limits for large video files
5. **Network timeouts**: Adjust timeout values for slow internet connections