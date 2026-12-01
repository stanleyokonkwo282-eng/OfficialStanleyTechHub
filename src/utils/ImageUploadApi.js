import axios from "axios";
import { getAuth } from "firebase/auth";

// Upload through the authenticated backend: never issue clients unrestricted
// ImageKit upload signatures. Signup calls this only after Firebase creates the
// account. accepted images are validated server-side as well as here.
const handleUpload = async (file, authUser = null) => {
  if (!file || !(file instanceof Blob)) throw new Error("No file selected");
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
  if (!allowedTypes.includes(file.type)) throw new Error("Please select a valid image file (JPEG, PNG, WEBP, GIF).");
  if (file.size > 5 * 1024 * 1024) throw new Error("File too large. Max size is 5 MB.");
  const user = authUser || getAuth().currentUser;
  if (!user) throw new Error("Please sign in before uploading an image.");
  const token = await user.getIdToken();
  const data = new FormData(); data.append("image", file);
  const baseUrl = import.meta.env.VITE_BASE_URL;
  if (!baseUrl) throw new Error("Image upload service is not configured.");
  const { data: response } = await axios.post(`${baseUrl}/upload/image`, data, { headers: { Authorization: `Bearer ${token}` }, timeout: 60000 });
  if (!response?.url) throw new Error("Image upload failed. Please try again.");
  return response.url;
};
export default handleUpload;
