import express from "express";
import fetch from "node-fetch";
import cors from "cors";

const app = express();
app.use(cors());

// PORT
const PORT = process.env.PORT || 3000;

// Your API credentials (stored safely in Vercel environment variables)
const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;

// OpenSky base URL
const OPENSKY_BASE = "https://opensky-network.org/api";

// Helper: Basic Auth header for OpenSky
function makeAuthHeader() {
  if (!CLIENT_ID || !CLIENT_SECRET) return {};
  const creds = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");
  return { Authorization: `Basic ${creds}` };
}

// GET /api/flight?callsign=BA283
app.get("/api/flight", async (req, res) => {
  const { callsign } = req.query;
  if (!callsign) return res.status(400).json({ error: "Missing callsign" });

  try {
    // 1) Try live state data
    const statesRes = await fetch(`${OPENSKY_BASE}/states/all`, { headers: makeAuthHeader() });
    if (!statesRes.ok) throw new Error(`OpenSky states fetch failed: ${statesRes.status}`);
    const statesJson = await statesRes.json();

    const match = statesJson.states?.find(
      (s) => s[1]?.trim().toUpperCase() === callsign.trim().toUpperCase()
    );

    if (match) {
      const flightData = {
        icao24: match[0],
        callsign: match[1]?.trim(),
        origin_country: match[2],
        time_position: match[3],
        last_contact: match[4],
        longitude: match[5],
        latitude: match[6],
        baro_altitude: match[7],
        on_ground: match[8],
        velocity: match[9],
        true_track: match[10],
        vertical_rate: match[11],
        geo_altitude: match[13],
        source: "live"
      };
      return res.json({ found: true, data: flightData });
    }

    // 2) If no live data, fallback to recent flights
    const now = Math.floor(Date.now() / 1000);
    const past = now - 3600 * 6; // last 6 hours
    const flightRes = await fetch(
      `${OPENSKY_BASE}/flights/callsign?callsign=${callsign}&begin=${past}&end=${now}`,
      { headers: makeAuthHeader() }
    );

    if (!flightRes.ok) throw new Error(`OpenSky flights fetch failed: ${flightRes.status}`);
    const flightJson = await flightRes.json();

    if (Array.isArray(flightJson) && flightJson.length > 0) {
      return res.json({ found: true, data: flightJson[flightJson.length - 1] });
    }

    // 3) If still nothing, return a safe placeholder
    return res.json({
      found: false,
      message: "No live or recent flight data found. Try a different callsign."
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "OpenSky fetch failed", details: err.message });
  }
});

// Start server
app.listen(PORT, () => console.log(`✅ OpenSky proxy running on port ${PORT}`));
