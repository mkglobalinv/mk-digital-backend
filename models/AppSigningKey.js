import mongoose from "mongoose";

// One upload keystore per reseller app. The keystore file lives on the server
// (never in git, never in a public folder); only its encrypted password is stored here.
const appSigningKeySchema = new mongoose.Schema({
  resellerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  alias: { type: String, required: true },
  encryptedPassword: { type: String, required: true, select: false },
  sha256Fingerprint: { type: String },
  createdForPackage: { type: String }
}, { timestamps: true });

export default mongoose.model("AppSigningKey", appSigningKeySchema);
