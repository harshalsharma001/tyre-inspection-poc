import { useState, useEffect } from "react";
import styles from "./ImageToText.module.css";
import tyreIcon from "./Image/TyreIcon.png";
import Loader from "./loader/Loader";

function ImageToText() {
  const [image, setImage] = useState(null);
  const [result, setResult] = useState("");
  const [displayText, setDisplayText] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];

    if (!file) return;

    // Check if file is an image
    if (!file.type.startsWith("image/")) {
      alert("Please select an image file only");
      e.target.value = ""; // reset input
      return;
    }

    setImage(file);
    setPreview(URL.createObjectURL(file));
    setDisplayText("");
  };

  const extractText = async () => {
    if (!image) return alert("Please upload an image");

    setLoading(true);
    setResult("");
    setDisplayText("");

    const base64Image = await toBase64(image);

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.REACT_APP_OPENAI_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Extract all the text from image and write in exactly same pattern  and please do not miss any text or do not replace it at your own.
                this is an demo text - SAFETY WARNING :: SERIOUS INJURY MAY RESULT FROM : TIRE FAILURE DUE TO UNDERINFLATION/OVERLOADING -- FOLLOW OWNER'S MANUAL OR TIRE PLACED IN VEHICLE.EXPLOSION OF TIRE/RIM ASSEMBLY DUE TO IMPROPER MOUNTING--NEVER EXCEED 40 PSI (275 kPa) TO SEAT BEADS--- INFLATE TO RECOMMENDED PRESSURE--MOUNT ONLY ON 15 INCH DIAMETER RIMS--ONLY SPECIALLY TRAINED PERSONS SHOULD MOUNT TIRES.
                and recognize the image very well."
`,
              },
              { type: "image_url", image_url: { url: base64Image } },
            ],
          },
        ],
      }),
    });

    const data = await response.json();
    setResult(data.choices[0].message.content);
    setLoading(false);
  };

  // Typewriter effect
  useEffect(() => {
    if (!result) return;
    let i = 0;
    const interval = setInterval(() => {
      setDisplayText((prev) => prev + result.charAt(i));
      i++;
      if (i >= result.length) clearInterval(interval);
    }, 30);
    return () => clearInterval(interval);
  }, [result]);

  const toBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = (error) => reject(error);
    });

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  return (
    <div className={styles.container}>
      {loading ? <Loader /> : ""}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <img src={tyreIcon} alt="tyreIcon" className={styles.tyre}></img>
        <h1 className={styles.title}>AI Tyre Inspector</h1>
      </div>
      <div className={styles.card}>
        {!loading ? (
          <div className={styles.uploadActions}>
            {isMobile ? (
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
            ) : (
              ""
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
        ) : (
          ""
        )}

        {preview && (
          <div className={styles.imageBox}>
            <img src={preview} alt="preview" />
          </div>
        )}

        {image && displayText === "" && (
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
            <pre className={styles.typewriter}>{displayText}</pre>
          </div>
        )}
      </div>
    </div>
  );
}

export default ImageToText;
