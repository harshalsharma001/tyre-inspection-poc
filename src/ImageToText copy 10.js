import { useState } from "react";
import imageCompression from "browser-image-compression";
import styles from "./ImageToText.module.css";
import tyreIcon from "./Image/TyreIcon.png";
import Loader from "./loader/Loader";

function ImageToText() {
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [displayText, setDisplayText] = useState("");
  const [loading, setLoading] = useState(false);

  /**
   * STEP 1: Image Upload
   * - Fix EXIF rotation
   * - Reduce size to avoid 413
   * - Add padding for curved tire text
   */
  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select an image file only");
      return;
    }

    try {
      const compressedImage = await imageCompression(file, {
        maxWidthOrHeight: 1800, // 🔥 reduced
        maxSizeMB: 2,          // 🔥 prevents 413
        useWebWorker: true,
        exifOrientation: true,
      });

      const paddedImage = await addPadding(compressedImage);

      setImage(paddedImage);
      setPreview(URL.createObjectURL(paddedImage));
      setDisplayText("");
    } catch (error) {
      console.error(error);
      alert("Image processing failed");
    }
  };

  /**
   * STEP 2: Add Padding
   * Prevents edge text cut-off
   */
  const addPadding = (file, paddingPercent = 0.12) =>
    new Promise((resolve) => {
      const img = new Image();
      img.src = URL.createObjectURL(file);

      img.onload = () => {
        const canvas = document.createElement("canvas");
        const padX = img.width * paddingPercent;
        const padY = img.height * paddingPercent;

        canvas.width = img.width + padX * 2;
        canvas.height = img.height + padY * 2;

        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, padX, padY);

        canvas.toBlob(
          (blob) => resolve(new File([blob], file.name, { type: file.type })),
          file.type,
          0.95
        );
      };
    });

  /**
   * STEP 3: Send Image to Backend
   * - multipart/form-data
   * - NO Content-Type header
   */
  const extractText = async () => {
    if (!image) return alert("Please upload an image");

    setLoading(true);
    setDisplayText("");

    try {
      const formData = new FormData();
      formData.append("image", image);

      const response = await fetch(
        "http://192.168.1.38:3500/user/v1/generateTestimony",
        {
          method: "POST",
          headers: {
            "access-token": process.env.REACT_APP_ACCESS_TOKEN,
            "api-key": process.env.REACT_APP_API_KEY,
            "device-id": process.env.REACT_APP_DEVICE_ID,
            "device-token": process.env.REACT_APP_DEVICE_TOKEN,
            "device-type": process.env.REACT_APP_DEVICE_TYPE,
          },
          body: formData,
        }
      );

      const result = await response.json();

      if (result.code === 200) {
        setDisplayText(result.data.testimony);
      } else {
        alert("OCR failed");
      }
    } catch (error) {
      console.error(error);
      alert("Failed to extract text");
    } finally {
      setLoading(false);
    }
  };

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  return (
    <div className={styles.container}>
      {loading && <Loader />}

      <div className={styles.header}>
        <img src={tyreIcon} alt="Tyre Icon" className={styles.tyre} />
        <h1 className={styles.title}>AI Tyre Inspector</h1>
      </div>

      <div className={styles.card}>
        {!loading && (
          <div className={styles.uploadActions}>
            {isMobile && (
              <label className={styles.cameraBtn}>
                Open Camera
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  hidden
                  onChange={handleImageUpload}
                />
              </label>
            )}

            <label className={styles.galleryBtn}>
              Choose Image
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={handleImageUpload}
              />
            </label>
          </div>
        )}

        {preview && (
          <div className={styles.imageBox}>
            <img src={preview} alt="Preview" />
          </div>
        )}

        {image && !displayText && (
          <button
            className={styles.button}
            onClick={extractText}
            disabled={loading}
          >
            {loading ? "Analyzing with AI..." : "Extract with AI"}
          </button>
        )}

        {displayText && (
          <div className={styles.resultBox}>
            <h3>📄 Extracted Details</h3>
            <pre className={styles.resultText}>{displayText}</pre>
          </div>
        )}
      </div>
    </div>
  );
}

export default ImageToText;
