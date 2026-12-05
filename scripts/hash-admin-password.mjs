import { pbkdf2Sync, randomBytes } from "node:crypto";
import { StringDecoder } from "node:string_decoder";
import { stdin, stdout } from "node:process";

const ITERATIONS = 600_000;
let password = await readPassword();

while (password.length < 16 || password.length > 256) {
  console.error("Password must be between 16 and 256 characters. Try again.");
  password = await readPassword();
}

const salt = randomBytes(16);
const hash = pbkdf2Sync(password, salt, ITERATIONS, 32, "sha256");
console.log(`pbkdf2-sha256$${ITERATIONS}$${salt.toString("base64")}$${hash.toString("base64")}`);

function readPassword() {
  if (!stdin.isTTY) throw new Error("Run this command in an interactive terminal.");

  return new Promise((resolve, reject) => {
    let password = "";
    const decoder = new StringDecoder("utf8");
    const finish = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };
    const onData = (chunk) => {
      for (const character of decoder.write(chunk)) {
        if (character === "\u0003") {
          finish();
          reject(new Error("Password generation cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          resolve(password);
          return;
        }
        if (character === "\u007f" || character === "\b") {
          if (password.length > 0) {
            password = Array.from(password).slice(0, -1).join("");
            stdout.write("\b \b");
          }
        } else if (character >= " ") {
          password += character;
          stdout.write("*");
        }
      }
    };

    stdout.write("Admin password (16-256 characters; masked): ");
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}
