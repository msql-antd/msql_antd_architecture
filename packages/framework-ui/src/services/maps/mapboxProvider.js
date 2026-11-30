import mapboxgl, {
  mapboxAccessToken,
  getRoute as requestMapboxRoute,
  reverseGeocode as requestMapboxReverseGeocode,
} from "../../utils/mapbox";
import { createGlMapProvider } from "./glMapProvider";

// Mapbox: its tiles, Directions and Geocoding, with config.mapboxAccessToken.
export const mapboxProvider = createGlMapProvider("mapbox", async (options) => {
  if (!mapboxAccessToken()) {
    throw new Error("config.mapboxAccessToken is required to use Mapbox");
  }
  return {
    gl: mapboxgl,
    style: options.style || "mapbox://styles/mapbox/dark-v11",
    route: requestMapboxRoute,
    reverseGeocode: (position) => requestMapboxReverseGeocode(position.lng, position.lat),
  };
});
