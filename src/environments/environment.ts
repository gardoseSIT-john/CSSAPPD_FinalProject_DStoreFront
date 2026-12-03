// Used by production builds (ng build).
// '/api' works when the shop and the API are served from the same domain.
// If the API is hosted somewhere else, put its full address here, for example
// 'https://pitstop-api.onrender.com/api', and set FRONTEND_ORIGIN in Backend/.env to the shop's address.
export const environment = {
  apiUrl: '/api', //apiUrl: 'https://pitstop-api-dmfi.onrender.com/api',
  cloudinaryCloudName: 'kggzq6ec',
  cloudinaryUploadPreset: 'ds_storefront',
};