import { apiRequest } from './http.js';

const draftPath = (branchId) => {
  if (!branchId) throw new Error('Selecciona una sucursal para preparar el mapa.');
  return `/branches/${encodeURIComponent(branchId)}/map/draft`;
};
const mapPath = branchId => draftPath(branchId).replace(/\/draft$/, '');

export const mapService = {
  readDraft({ branchId, accessToken }) {
    return apiRequest(draftPath(branchId), { accessToken });
  },
  saveDraft({ branchId, accessToken, baseVersion, document, links }) {
    return apiRequest(draftPath(branchId), {
      method: 'PUT', accessToken, body: { base_version: baseVersion, document,
        ...(links === undefined ? {} : { links }) },
    });
  },
  readPublished({ branchId, accessToken }) {
    return apiRequest(mapPath(branchId), { accessToken });
  },
  publish({ branchId, accessToken, baseVersion, basePublishedVersion }) {
    return apiRequest(`${mapPath(branchId)}/publish`, { method: 'POST', accessToken,
      body: { base_version: baseVersion, base_published_version: basePublishedVersion } });
  },
};
