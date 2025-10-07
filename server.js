import express from "express";
import fetch from "node-fetch";
import cors from "cors";

const app = express();
app.use(cors());

const PORT = process.env.PORT || 3000;
const OPENSKY_USERNAME = process.env.OPENSKY_USERNAME || "thebluedsic-api-client";
const OPENSKY_PASSWORD = process.env.OPENSKY_PASSWORD || "RXSi6Q8ifO9MYJ9dkMws6efHrK1t6sEV";

const OPENSKY_BASE = "https://opensky-network.org/api";

function makeAuthHeader() {
  if (!OPENSKY_USERNAME || !OPENSKY_PASSWORD) return {};
  const creds = Buffer.from(`${OPENSKY_USERNAME}:${OPENSKY_PASSWORD}`).toString("base64");
  return { Authorization: `Basic ${creds}` };
}

app.get("/api/flight", async (req, res) => {
  const { callsign } = req.query;
  if (!callsign) return res.status(400).json({ error: "Missing callsign" });

  try {
    const statesRes = await fetch(`${OPENSKY_BASE}/states/all`, { headers: makeAuthHeader() });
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
      };
      return res.json({ found: true, data: flightData });
    }

    const now = Math.floor(Date.now() / 1000);
    const past = now - 3600 * 6;
    const flightRes = await fetch(
      `${OPENSKY_BASE}/flights/callsign?callsign=${callsign}&begin=${past}&end=${now}`,
      { headers: makeAuthHeader() }
    );
    const flightJson = await flightRes.json();

    if (Array.isArray(flightJson) && flightJson.length > 0) {
      return res.json({ found: true, data: flightJson[0] });
    } else {
      return res.json({ found: false, message: "No recent flights found" });
    }
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "OpenSky fetch failed" });
  }
});

app.listen(PORT, () => console.log(`✅ OpenSky proxy running on port ${PORT}`));
