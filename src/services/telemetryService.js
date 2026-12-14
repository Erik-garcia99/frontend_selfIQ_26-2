import { apiRequest } from './http.js';
import { normalizeRoiOccupancy } from '../utils/roiOccupancy.js';

export const getTelemetryBranches = (accessToken) => apiRequest('/telemetry/branches', { accessToken });
export const getLatestTemperature = (branchId, accessToken) => apiRequest(
  `/branches/${encodeURIComponent(branchId)}/telemetry/temperature/latest`, { accessToken },
);
export const getLatestOccupancy = (branchId, accessToken) => apiRequest(
  `/branches/${encodeURIComponent(branchId)}/telemetry/occupancy/latest`, { accessToken },
);

export const getLatestBattery = ({ branchId, deviceId, accessToken }) => apiRequest(
  `/branches/${encodeURIComponent(branchId)}/devices/${encodeURIComponent(deviceId)}/battery/latest`,
  { accessToken },
);

export const getBatteryHistory = ({ branchId, deviceId, start, end, window = '1h', accessToken }) => {
  const params = new URLSearchParams({ window });
  if (start) params.set('start', start);
  if (end) params.set('end', end);
  return apiRequest(
    `/branches/${encodeURIComponent(branchId)}/devices/${encodeURIComponent(deviceId)}/battery/history?${params}`,
    { accessToken },
  );
};

export async function getLatestRoiOccupancy({ branchId, roiId, accessToken }) {
  const value = await apiRequest(
    `/branches/${encodeURIComponent(branchId)}/rois/${encodeURIComponent(roiId)}/occupancy/latest`,
    { accessToken },
  );
  return normalizeRoiOccupancy(value, { branchId, roiId });
}
