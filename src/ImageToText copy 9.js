import { useState } from "react";
import imageCompression from "browser-image-compression";
import styles from "./ImageToText.module.css";
import tyreIcon from "./Image/TyreIcon.png";
import Loader from "./loader/Loader";

function ImageToText() {
  const [image, setImage] = useState(null);
  const [displayText, setDisplayText] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);

  /**
   * STEP 1:
   * Handle image selection (camera or gallery)
   * - Fix EXIF orientation (CRITICAL for mobile camera)
   * - Prevent aggressive resizing
   */
  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select an image file only");
      e.target.value = "";
      return;
    }

    try {
      // Normalize EXIF orientation (VERY IMPORTANT)
      const compressedImage = await imageCompression(file, {
        maxWidthOrHeight: 3000, // Keep high resolution
        useWebWorker: true,
        exifOrientation: true, // 🔴 Fix mobile camera rotation
      });

      // Add padding to prevent edge text loss
      const paddedImage = await addPadding(compressedImage);

      setImage(paddedImage);
      setPreview(URL.createObjectURL(paddedImage));
      setDisplayText("");
    } catch (err) {
      console.error("Image processing failed:", err);
      alert("Failed to process image. Please try again.");
    }
  };

  /**
   * STEP 2:
   * Add padding around the image
   * - Prevents curved / edge tire text from being cut
   * - Especially important for mobile camera captures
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

        // Black background works best for tire OCR
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.drawImage(img, padX, padY);

        canvas.toBlob(
          (blob) => {
            resolve(new File([blob], file.name, { type: file.type }));
          },
          file.type,
          1
        );
      };
    });

  /**
   * STEP 3:
   * Convert image to Base64 for OpenAI API
   */
  const toBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = (error) => reject(error);
    });

  /**
   * STEP 4:
   * Send image + strict OCR prompt to OpenAI
   */
  const extractText = async () => {
    if (!image) return alert("Please upload an image");

    setLoading(true);
    setDisplayText("");

    try {
      const base64Image = await toBase64(image);

      const response = await fetch(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.REACT_APP_OPENAI_KEY}`,
          },
          body: JSON.stringify({
            model: "gpt-4o",
            temperature: 0,
            top_p: 1,
            messages: [
              {
                role: "system",
                content:
                  "You are a high-precision OCR engine specialized in embossed and curved tire text.",
              },
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: `You are a STRICT OCR COPYING MACHINE for tire sidewall safety text.

Your ONLY task is to COPY text EXACTLY AS PRINTED
and OUTPUT it in the SAME SEQUENCE the MANUFACTURER PRINTED IT.

════════════════════════════════════════════════════════════
ABSOLUTE ORDERING RULE (MOST IMPORTANT – DO NOT VIOLATE)
════════════════════════════════════════════════════════════

⚠️ The tire safety warning is NOT random text.
It follows a FIXED MANUFACTURER LOGICAL PRINT ORDER.

YOU MUST FOLLOW THIS ORDER STRICTLY:

1️⃣ SAFETY WARNING title
2️⃣ Cause of failure (UNDERINFLATION / OVERLOADING)
3️⃣ Owner / vehicle instruction reference
4️⃣ Injury consequence warning
5️⃣ Explosion / improper mounting warning
6️⃣ Maximum PSI / bead seating warning
7️⃣ Inflation + rim size instruction
8️⃣ Technician-only mounting warning

❌ DO NOT change this order under ANY condition  
❌ DO NOT move "SERIOUS INJURY MAY RESULT FROM" to the beginning  
❌ DO NOT join sentences based on visual proximity  
❌ DO NOT prioritize vertical or radial position  

If text appears earlier visually BUT belongs later logically,
YOU MUST PLACE IT LATER.

════════════════════════════════════════════════════════════
CURVED TEXT READING RULE
════════════════════════════════════════════════════════════

- Read text ALONG the tire circumference
- Follow the PRINT FLOW, not camera angle
- Treat all safety text as ONE CONTINUOUS MESSAGE
- Line breaks on rubber do NOT mean order change

════════════════════════════════════════════════════════════
COPYING RULES (STRICT)
════════════════════════════════════════════════════════════

- Copy characters EXACTLY (case, spacing, symbols)
- Do NOT correct grammar
- Do NOT merge or split words
- Preserve punctuation (: — -- . ())
- If unreadable → [UNCLEAR]
- If cut → copy only visible part

════════════════════════════════════════════════════════════
OUTPUT FORMAT
════════════════════════════════════════════════════════════

- Single continuous paragraph
- NO reordering
- NO explanation
- NO markdown

════════════════════════════════════════════════════════════
BEGIN EXTRACTION
════════════════════════════════════════════════════════════
`,
                  },
                  {
                    type: "image_url",
                    image_url: { url: base64Image },
                  },
                ],
              },
            ],
          }),
        }
      );

      const data = await response.json();
      setDisplayText(data.choices?.[0]?.message?.content || "");
    } catch (err) {
      console.error("OCR failed:", err);
      alert("Failed to extract text. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  return (
    <div className={styles.container}>
      {loading && <Loader />}

      <div className={styles.header}>
        <img src={tyreIcon} alt="tyreIcon" className={styles.tyre} />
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
            <img src={preview} alt="preview" />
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
