import express from "express";
import redis from "redis";
import cors from "cors";
import { v4 as uuidv4 } from "uuid";

const app = express();
app.use(cors());
app.use(express.json());

// Redis clients
const redisPublisher = redis.createClient({
  url: `redis://${process.env.REDIS_HOST || "localhost"}:${
    process.env.REDIS_PORT || 6379
  }`,
});

const redisSubscriber = redisPublisher.duplicate();

// Store active connections
const clients = new Map();
const EPISODE_UPDATES_CHANNEL = "episode_updates";

// Connect to Redis
Promise.all([redisPublisher.connect(), redisSubscriber.connect()])
  .then(() => {
    console.log("Connected to Redis");

    // Subscribe to episode updates
    redisSubscriber.subscribe(EPISODE_UPDATES_CHANNEL, (message) => {
      console.log("Received message from Redis:", message);
      const update = JSON.parse(message);
      broadcastToClients(update);
    });
  })
  .catch((err) => {
    console.error("Redis connection error:", err);
  });

// Middleware to parse JSON
app.use(express.json());

// SSE endpoint for episode updates
app.get("/api/episodes/updates", (req, res) => {
  const clientId = uuidv4();

  // Set headers for SSE
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
  });

  // Send initial connection message
  res.write(
    `data: ${JSON.stringify({
      type: "connected",
      clientId,
      message: "Connected to episode updates",
    })}\n\n`
  );

  // Store the connection
  clients.set(clientId, res);

  // Send initial episode list
  sendInitialEpisodes(res);

  // Handle client disconnect
  req.on("close", () => {
    console.log(`Client ${clientId} disconnected`);
    clients.delete(clientId);
    res.end();
  });

  // Heartbeat to keep connection alive
  const heartbeat = setInterval(() => {
    if (clients.has(clientId)) {
      res.write(
        `data: ${JSON.stringify({
          type: "heartbeat",
          timestamp: new Date().toISOString(),
        })}\n\n`
      );
    } else {
      clearInterval(heartbeat);
    }
  }, 30000);
});

// Endpoint to update an episode (simulates another service updating)
app.post("/api/episodes/:id/update", async (req, res) => {
  const episodeId = req.params.id;
  const update = req.body;

  const episodeUpdate = {
    id: episodeId,
    type: "episode_updated",
    data: {
      ...update,
      updatedAt: new Date().toISOString(),
      episodeId,
    },
    timestamp: new Date().toISOString(),
  };

  try {
    // Publish to Redis channel
    await redisPublisher.publish(
      EPISODE_UPDATES_CHANNEL,
      JSON.stringify(episodeUpdate)
    );

    res.json({
      success: true,
      message: "Update published",
      update: episodeUpdate,
    });
  } catch (error) {
    console.error("Error publishing update:", error);
    res.status(500).json({ error: "Failed to publish update" });
  }
});

// Get current episodes
app.get("/api/episodes", (req, res) => {
  const episodes = generateSampleEpisodes();
  res.json(episodes);
});

// Helper functions
function generateSampleEpisodes() {
  return [
    {
      id: "1",
      title: "Episode 1: The Beginning",
      status: "released",
      progress: 100,
      updatedAt: new Date().toISOString(),
    },
    {
      id: "2",
      title: "Episode 2: The Journey",
      status: "released",
      progress: 100,
      updatedAt: new Date().toISOString(),
    },
    {
      id: "3",
      title: "Episode 3: The Challenge",
      status: "in_progress",
      progress: 75,
      updatedAt: new Date().toISOString(),
    },
    {
      id: "4",
      title: "Episode 4: The Revelation",
      status: "pending",
      progress: 0,
      updatedAt: new Date().toISOString(),
    },
    {
      id: "5",
      title: "Episode 5: The Conclusion",
      status: "pending",
      progress: 0,
      updatedAt: new Date().toISOString(),
    },
  ];
}

async function sendInitialEpisodes(res) {
  const episodes = generateSampleEpisodes();
  res.write(
    `data: ${JSON.stringify({
      type: "initial_episodes",
      data: episodes,
      timestamp: new Date().toISOString(),
    })}\n\n`
  );
}

function broadcastToClients(update) {
  console.log(`Broadcasting update to ${clients.size} clients`);

  clients.forEach((res, clientId) => {
    try {
      res.write(`data: ${JSON.stringify(update)}\n\n`);
    } catch (error) {
      console.error(`Error sending to client ${clientId}:`, error);
      clients.delete(clientId);
    }
  });
}

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    redis: redisPublisher.isOpen ? "connected" : "disconnected",
    clients: clients.size,
    timestamp: new Date().toISOString(),
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`SSE endpoint: http://localhost:${PORT}/api/episodes/updates`);
});
