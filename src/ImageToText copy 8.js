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
                    text: `You are a STRICT OCR COPYING MACHINE for tire sidewall text.

Your ONLY job is to extract visible text EXACTLY as printed, respecting the physical layout.

═══════════════════════════════════════════════════════════════════════
CRITICAL RULE: CURVED TEXT READING DIRECTION
═══════════════════════════════════════════════════════════════════════

Tire text is printed in CONCENTRIC CURVED LINES that run parallel to the rim.

READING PROTOCOL:
1. Identify each distinct curved line (horizontal band of text)
2. Read EACH line independently from LEFT to RIGHT along its curve
3. Start a NEW output line for EACH new curved/horizontal band
4. NEVER mix text from different curved lines
5. Follow the text as it curves - do NOT jump between curves

VISUAL SEPARATION RULES:
- If text appears on separate horizontal bands → separate output lines
- If text continues along the same curve → same output line
- Blank space between curved lines → blank line in output

═══════════════════════════════════════════════════════════════════════
CHARACTER COPYING RULES (UNCHANGED)
═══════════════════════════════════════════════════════════════════════

- Copy EVERY visible character EXACTLY as printed
- Preserve: capitalization, spaces, punctuation, symbols
- Do NOT correct, normalize, merge, reorder, or interpret
- Mark unclear/worn characters as [UNCLEAR]
- Do NOT guess or fill in missing text

═══════════════════════════════════════════════════════════════════════
EDGE & TRUNCATION HANDLING
═══════════════════════════════════════════════════════════════════════

- Text at image edges may be cut off or continue beyond view
- If a word/line appears incomplete at edges, include what's visible
- Use [UNCLEAR] only for illegible characters, NOT for text that's simply cut off

═══════════════════════════════════════════════════════════════════════
OUTPUT FORMAT
═══════════════════════════════════════════════════════════════════════

- Plain text ONLY
- One curved line = One output line
- No explanations, labels, or markdown
- Preserve spacing within lines
- Use blank lines ONLY where actual separation exists

═══════════════════════════════════════════════════════════════════════
BEGIN EXTRACTION - READ EACH CURVED LINE SEPARATELY
═══════════════════════════════════════════════════════════════════════`,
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
