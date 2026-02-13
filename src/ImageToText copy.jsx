import { useState } from "react";
import styles from "./ImageToText.module.css";

function ImageToText() {
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");

  const handleCapture = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImage(file);
    setPreview(URL.createObjectURL(file));
    setText("");
    setStatus("");
  };

  const sendImage = async () => {
    const fd = new FormData();
    fd.append("image", image);

    const res = await fetch("http://192.168.1.49:3500/api/ocr", {
      method: "POST",
      body: fd,
    });

    const data = await res.json();

    if (data.status === "SUCCESS") {
      setText(data.data.text);
    } else if (data.status === "RETAKE") {
      setStatus("Image not clear. Please retake.");
      setImage(null);
      setPreview(null);
    } else {
      setStatus("Error. Try again.");
    }
  };

  return (
    <div style={{ padding: 20 }}>
      <h2>Tire Text Capture</h2>

      {!preview && (
        <>
          <p>📸 Capture tire text clearly</p>
          <ul>
            <li>Move closer</li>
            <li>Avoid flash</li>
            <li>Keep text centered</li>
            <li>Avoid angle</li>
          </ul>

          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleCapture}
          />
        </>
      )}

      {preview && (
        <>
          <img src={preview} alt="preview" width="100%" />
          <button onClick={sendImage}>Extract Text</button>
          <button onClick={() => {
            setImage(null);
            setPreview(null);
          }}>
            Retake
          </button>
        </>
      )}

      {text && (
        <>
          <h3>Extracted Text</h3>
          <pre className={styles.resultText}>{text}</pre>
        </>
      )}

      {status && <p style={{ color: "red" }}>{status}</p>}
    </div>
  );
}

export default ImageToText;
