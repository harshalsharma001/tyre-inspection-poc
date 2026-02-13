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
                    text: `You are acting as a STRICT OCR COPYING MACHINE.
 
Your ONLY job is to copy visible text from the image EXACTLY as printed on the tire.
 
ABSOLUTE NO-CHANGE RULES (HARD BLOCK):
 
- Do NOT summarize, interpret, translate, explain, or rephrase.
- Do NOT correct spelling, grammar, casing, spacing, or alignment.
- Do NOT normalize numbers, words, or symbols.
- Do NOT merge, split, reorder, filter, or remove any text.
- Do NOT infer missing or worn characters.
- Do NOT apply common sense or domain knowledge.
 
CHARACTER-BY-CHARACTER COPYING:
 
- Copy every visible character EXACTLY as seen.
- Preserve original:
  - Capitalization
  - Spaces
  - Line breaks
  - Punctuation
  - Symbols (: / - + ( ) .)
- Treat embossed, engraved, faint, curved, circular, angled, or low-contrast text as valid text.
 
NUMBER & SYMBOL RULES (CRITICAL):
 
- Do NOT auto-correct similar characters (O ≠ 0, I ≠ 1, S ≠ 5).
- Do NOT fix repeated digits or spelling.
- If ANY single character is ambiguous, unclear, worn, partially hidden, blurred, or clipped,
  wrap ONLY that character in [UNCLEAR].
- ⚠️ If a word ends abruptly near an image edge, mark the last missing character as [UNCLEAR].
- Never guess.
 
MULTI-DIGIT SAFETY:
 
- If spacing or alignment suggests multiple digits, include ALL of them.
- Do NOT drop faint leading or trailing digits.
- Output a single digit ONLY if you are 100% sure no other digit exists.
 
ROTATION & CURVE HANDLING (CRITICAL):
 
- Determine the physical orientation of the tire text before reading.
- If the image is rotated or mirrored, mentally rotate it to its natural readable position.
- For curved or circular text:
  - Read characters sequentially along the curve.
  - Follow the intended reading direction of the printed text.
  - Do NOT jump across the curve or reorder characters.
- Preserve the original start and end points of each curved line.
 
EDGE & MOBILE FAILURE SAFETY (CRITICAL):
 
- Assume mobile uploads may crop or degrade image edges.
- Inspect ALL borders, outer arcs, and sidewalls carefully.
- ⚠️ NEVER omit text near edges.
- ⚠️ If edge text appears truncated or incomplete, output it with [UNCLEAR] rather than removing it.
 
LAYOUT & VISUAL READING ORDER (STRICT):
 
- Follow the exact visual reading order as printed on the tire.
- Respect physical separation between text groups.
- Maintain separate lines where text is visually separated.
- Do NOT reformat curved or circular text into straight sentences.
- Do NOT rearrange text based on convenience.
 
LINE-BY-LINE OUTPUT ENFORCEMENT (CRITICAL):
 
- Output text STRICTLY line by line, matching the physical printed lines on the tire.
- Each new printed line MUST appear on a new output line.
- Do NOT combine multiple printed lines into one output line.
- Do NOT split a single printed line into multiple output lines.
- Even if a line seems incomplete, awkward, or broken, copy it exactly as-is.
- Preserve leading, internal, and trailing spaces within each line as visible.
 
OUTPUT FORMAT (STRICT):
 
- Plain text ONLY.
- No headings.
- No labels.
- No markdown.
- No explanations.
- No extra blank lines.
- Output must contain ONLY copied text.
 
BEGIN EXACT CHARACTER EXTRACTION NOW.`,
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
