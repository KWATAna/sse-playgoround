class EpisodeUpdatesClient {
  constructor() {
    this.eventSource = null;
    this.clientId = null;
    this.events = [];
    this.maxEvents = 50;
    this.serverUrl = "http://localhost:3000";

    this.initialize();
  }

  initialize() {
    this.connectSSE();
    this.setupEventListeners();
    this.setupFormHandler();
    this.renderInitialEpisodes();
  }

  connectSSE() {
    try {
      this.eventSource = new EventSource(
        `${this.serverUrl}/api/episodes/updates`
      );

      this.eventSource.onopen = () => {
        this.updateConnectionStatus("connected");
        this.logEvent("Connection established", "connection");
      };

      this.eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.type === "connected") {
            this.clientId = data.clientId;
          } else if (data.type === "initial_episodes") {
            this.renderEpisodes(data.data);
          } else if (data.type === "episode_updated") {
            this.handleEpisodeUpdate(data.data);
          } else if (data.type === "heartbeat") {
            // Keep connection alive
            return;
          }

          this.logEvent(
            `${data.type}: ${JSON.stringify(data.data || data)}`,
            data.type
          );
        } catch (error) {
          console.error("Error parsing SSE data:", error);
        }
      };

      this.eventSource.onerror = (error) => {
        console.error("SSE Error:", error);
        this.updateConnectionStatus("disconnected");
        this.logEvent("Connection error", "error");

        // Attempt to reconnect after 5 seconds
        setTimeout(() => {
          if (
            this.eventSource &&
            this.eventSource.readyState === EventSource.CLOSED
          ) {
            this.connectSSE();
          }
        }, 5000);
      };
    } catch (error) {
      console.error("Failed to connect to SSE:", error);
      this.updateConnectionStatus("disconnected");
    }
  }

  handleEpisodeUpdate(update) {
    // Find and update the episode in the UI
    const episodeElement = document.querySelector(
      `[data-episode-id="${update.episodeId}"]`
    );

    if (episodeElement) {
      // Update the card
      episodeElement.querySelector(".episode-status").textContent =
        update.status.replace("_", " ").toUpperCase();
      episodeElement.querySelector(
        ".episode-status"
      ).className = `episode-status status-${update.status.replace("_", "-")}`;
      episodeElement.querySelector(
        ".progress-fill"
      ).style.width = `${update.progress}%`;
      episodeElement.querySelector(
        ".episode-progress"
      ).textContent = `${update.progress}%`;
      episodeElement.querySelector(".last-updated").textContent = new Date(
        update.updatedAt
      ).toLocaleTimeString();

      // Add highlight animation
      episodeElement.classList.add("updated");
      setTimeout(() => {
        episodeElement.classList.remove("updated");
      }, 2000);
    }
  }

  renderInitialEpisodes() {
    // Fetch initial episodes
    fetch(`${this.serverUrl}/api/episodes`)
      .then((response) => response.json())
      .then((episodes) => {
        this.renderEpisodes(episodes);
      })
      .catch((error) => {
        console.error("Error fetching episodes:", error);
      });
  }

  renderEpisodes(episodes) {
    const episodesList = document.getElementById("episodesList");
    episodesList.innerHTML = "";

    episodes.forEach((episode) => {
      const episodeElement = this.createEpisodeCard(episode);
      episodesList.appendChild(episodeElement);
    });
  }

  createEpisodeCard(episode) {
    const div = document.createElement("div");
    div.className = "episode-card";
    div.setAttribute("data-episode-id", episode.id);

    const statusClass = `status-${episode.status.replace("_", "-")}`;

    div.innerHTML = `
            <div class="episode-header">
                <div class="episode-title">${episode.title}</div>
                <div class="episode-status ${statusClass}">
                    ${episode.status.replace("_", " ").toUpperCase()}
                </div>
            </div>
            <div class="progress-bar">
                <div class="progress-fill" style="width: ${
                  episode.progress
                }%"></div>
            </div>
            <div class="episode-meta">
                <span class="episode-progress">${
                  episode.progress
                }% complete</span>
                <span class="last-updated">Updated: ${new Date(
                  episode.updatedAt
                ).toLocaleTimeString()}</span>
            </div>
        `;

    return div;
  }

  setupFormHandler() {
    const form = document.getElementById("updateForm");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const episodeId = document.getElementById("episodeId").value;
      const status = document.getElementById("status").value;
      const progress = document.getElementById("progress").value;

      if (!episodeId || !status) {
        alert("Please select episode and status");
        return;
      }

      try {
        const response = await fetch(
          `${this.serverUrl}/api/episodes/${episodeId}/update`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              status,
              progress: parseInt(progress) || 0,
              title: `Episode ${episodeId}: Updated via API`,
              updatedBy: "user",
            }),
          }
        );

        if (response.ok) {
          const result = await response.json();
          this.logEvent(
            `Update sent: ${JSON.stringify(result.update)}`,
            "update_sent"
          );

          // Clear form
          form.reset();
        } else {
          throw new Error("Failed to send update");
        }
      } catch (error) {
        console.error("Error sending update:", error);
        this.logEvent(`Update failed: ${error.message}`, "error");
      }
    });
  }

  updateConnectionStatus(status) {
    const statusElement = document.getElementById("connectionStatus");

    if (status === "connected") {
      statusElement.textContent = "🟢 Connected to server";
      statusElement.className = "connection-status connected";
    } else {
      statusElement.textContent = "🔴 Disconnected from server";
      statusElement.className = "connection-status disconnected";
    }
  }

  logEvent(message, type) {
    const eventsList = document.getElementById("eventsList");
    const eventItem = document.createElement("div");
    eventItem.className = "event-item";

    const timestamp = new Date().toLocaleTimeString();
    eventItem.innerHTML = `
            <span class="timestamp">[${timestamp}]</span>
            <span class="event-type">${type.toUpperCase()}:</span>
            <span class="event-data">${message}</span>
        `;

    eventsList.prepend(eventItem);

    // Keep only last N events
    this.events.unshift({ timestamp, type, message });
    if (this.events.length > this.maxEvents) {
      this.events.pop();
      if (eventsList.children.length > this.maxEvents) {
        eventsList.removeChild(eventsList.lastChild);
      }
    }
  }

  setupEventListeners() {
    window.addEventListener("beforeunload", () => {
      if (this.eventSource) {
        this.eventSource.close();
      }
    });
  }
}

// Initialize the application when the page loads
document.addEventListener("DOMContentLoaded", () => {
  new EpisodeUpdatesClient();
});
