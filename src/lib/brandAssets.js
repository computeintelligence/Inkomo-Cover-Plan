// Public brand images live in the Supabase storage bucket. The project URL is read
// from the environment so it is not duplicated (and committed) in every component.
const BASE_URL = import.meta.env.VITE_SUPABASE_URL;

export const brandAsset = (file) =>
  `${BASE_URL}/storage/v1/object/public/brand-assets/${file}`;
