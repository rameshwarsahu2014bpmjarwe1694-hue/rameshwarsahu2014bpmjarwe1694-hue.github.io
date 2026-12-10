// Page loaded
window.onload = function () {
console.log("script.js loaded");
};

/* Firebase wait helper */
function waitForFirebase(callback) {
if (
window.auth &&
window.db &&
window.signInWithEmailAndPassword &&
window.createUserWithEmailAndPassword &&
window.sendPasswordResetEmail
) {
callback();
} else {
setTimeout(function () {
waitForFirebase(callback);
}, 300);
}
}

/* =========================
ADMIN LOGIN
========================= */
window.adminLogin = function () {

const email = document.getElementById("adminEmail").value.trim();
const password = document.getElementById("adminPassword").value;

if (!email || !password) {
alert("Enter email and password");
return;
}

waitForFirebase(function () {

window.signInWithEmailAndPassword(window.auth, email, password)
.then(function () {
alert("Admin Login Successful");
localStorage.setItem("isAdmin", "true");
window.location.href = "admin-panel.html";
})
.catch(function (error) {
alert(error.message);
});

});

};

/* =========================
CANDIDATE LOGIN
========================= */
window.candidateLogin = function () {

const email = document.getElementById("loginEmail").value.trim();
const password = document.getElementById("loginPassword").value;

if (!email || !password) {
alert("Enter email and password");
return;
}

waitForFirebase(function () {

window.signInWithEmailAndPassword(window.auth, email, password)
.then(async function (userCredential) {

const user = userCredential.user;

const { doc, getDoc, setDoc } = await import(
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"
);

const ref = doc(window.db, "candidates", user.uid);
const snap = await getDoc(ref);

if (!snap.exists()) {
await setDoc(ref, {
uid: user.uid,
email: user.email,
name: "",
mobile: "",
createdAt: new Date().toISOString()
});
}

// Save Firebase authenticated user for second verification
window.pendingSecondFactorUser = user;
window.pendingSecondFactorIdToken = await user.getIdToken();

// Hide email/password login controls
document.getElementById("loginEmail").hidden = true;
document.getElementById("loginPassword").hidden = true;

document.querySelector(
    'button[onclick="candidateLogin()"]'
).hidden = true;

document.querySelectorAll(".login-box > a").forEach(function(link) {
    link.hidden = true;
});

// Show second-factor screen
document.getElementById("secondFactorSection").hidden = false;

document.getElementById("secondFactorStatus").textContent =
    "अब Fingerprint, OTP या Passkey से सत्यापन करें।";

})
.catch(function (error) {
alert(error.message);
});

});

};

/* =========================
CANDIDATE PASSKEY LOGIN
========================= */

window.candidatePasskeyLogin = async function () {

    const email = document.getElementById("loginEmail").value.trim();
    const status = document.getElementById("passkeyStatus");

    if (!email) {
        alert("Please enter your registered email first.");
        return;
    }

    if (!window.PublicKeyCredential || !navigator.credentials) {
        alert("Passkey is not supported in this browser.");
        return;
    }

    const BACKEND_URL = "https://payment-backend-2-g6go.onrender.com";

    function decodeBase64URL(value) {
        const base64 = value
            .replace(/-/g, "+")
            .replace(/_/g, "/");

        const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);

        return Uint8Array.from(
            atob(padded),
            character => character.charCodeAt(0)
        );
    }

    function encodeBase64URL(buffer) {
        const bytes = new Uint8Array(buffer);
        let binary = "";

        bytes.forEach(byte => {
            binary += String.fromCharCode(byte);
        });

        return btoa(binary)
            .replace(/\+/g, "-")
            .replace(/\//g, "_")
            .replace(/=+$/g, "");
    }

    try {

        if (status) {
            status.textContent = "Preparing Passkey login...";
        }

        // Step 1: Request authentication options

        const startResponse = await fetch(
            `${BACKEND_URL}/api/passkey/auth/start`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ email })
            }
        );

        const startData = await startResponse.json();

        if (!startResponse.ok || !startData.success) {
            throw new Error(
                startData.error || "Passkey login unavailable."
            );
        }

        const publicKey = startData.options;

        publicKey.challenge = decodeBase64URL(publicKey.challenge);

        if (publicKey.allowCredentials) {
            publicKey.allowCredentials =
                publicKey.allowCredentials.map(item => ({
                    ...item,
                    id: decodeBase64URL(item.id)
                }));
        }

        // Step 2: Ask browser/device for Passkey

        if (status) {
            status.textContent = "Verify your Passkey...";
        }

        const assertion = await navigator.credentials.get({
            publicKey
        });

        if (!assertion) {
            throw new Error("Passkey verification cancelled.");
        }

        // Step 3: Convert assertion to JSON

        const credential = {
            id: assertion.id,
            rawId: encodeBase64URL(assertion.rawId),
            type: assertion.type,

            response: {
                clientDataJSON: encodeBase64URL(
                    assertion.response.clientDataJSON
                ),

                authenticatorData: encodeBase64URL(
                    assertion.response.authenticatorData
                ),

                signature: encodeBase64URL(
                    assertion.response.signature
                ),

                userHandle: assertion.response.userHandle
                    ? encodeBase64URL(assertion.response.userHandle)
                    : null
            },

            clientExtensionResults:
                assertion.getClientExtensionResults()
        };

        // Step 4: Verify assertion on server

        if (status) {
            status.textContent = "Verifying Passkey...";
        }

        const verifyResponse = await fetch(
            `${BACKEND_URL}/api/passkey/auth/complete`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    challengeId: startData.challengeId,
                    credential
                })
            }
        );

        const verifyData = await verifyResponse.json();

        if (
            !verifyResponse.ok ||
            !verifyData.success ||
            !verifyData.firebaseCustomToken
        ) {
            throw new Error(
                verifyData.error || "Passkey verification failed."
            );
        }

        // Step 5: Firebase login using Custom Token

        if (!window.signInWithCustomToken) {
            throw new Error("Firebase Custom Token login is not ready.");
        }

        const userCredential = await window.signInWithCustomToken(
            window.auth,
            verifyData.firebaseCustomToken
        );

        const user = userCredential.user;

        // Ensure candidate profile exists

        const { doc, getDoc, setDoc } = await import(
            "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"
        );

        const candidateRef = doc(window.db, "candidates", user.uid);
        const candidateSnapshot = await getDoc(candidateRef);

        if (!candidateSnapshot.exists()) {
            await setDoc(candidateRef, {
                uid: user.uid,
                email: user.email,
                name: "",
                mobile: "",
                createdAt: new Date().toISOString()
            });
        }

        if (status) {
            status.textContent = "Login successful.";
        }

        window.location.href = "dashboard.html";

    } catch (error) {

        console.error("Passkey login error:", error);

        if (status) {
            status.textContent = "Passkey login failed.";
        }

        alert(
            error.name === "NotAllowedError"
                ? "Passkey cancelled or not available on this device."
                : error.message || "Passkey login failed."
        );
    }
};

/* =========================
RESET PASSWORD
========================= */
window.resetPassword = function () {

const email = document.getElementById("loginEmail").value.trim();

if (!email) {
alert("Please enter your registered email first.");
return;
}

waitForFirebase(function () {

window.sendPasswordResetEmail(window.auth, email)
.then(() => {
alert("Password reset link sent.\nCheck Inbox + Spam folder.");
})
.catch((error) => {
alert(error.message);
});

});

};

/* =========================
REGISTER
========================= */
window.register = function () {

const name = document.getElementById("name").value.trim();
const mobile = document.getElementById("mobile").value.trim();
const email = document.getElementById("email").value.trim();
const password = document.getElementById("password").value;

if (!name || !mobile || !email || !password) {
alert("Fill all fields");
return;
}

waitForFirebase(async function () {

try {

const userCredential =
await window.createUserWithEmailAndPassword(window.auth, email, password);

const uid = userCredential.user.uid;

const { doc, setDoc } = await import(
"https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"
);

await setDoc(doc(window.db, "candidates", uid), {
name: name,
mobile: mobile,
email: email,
uid: uid,
createdAt: new Date().toISOString()
});

alert("Registration Successful");
window.location.href = "login.html";

} catch (error) {

if (error.code === "auth/email-already-in-use") {
alert("This email is already registered. Please login.");
} 
else if (error.code === "auth/invalid-email") {
alert("Invalid email format");
} 
else if (error.code === "auth/weak-password") {
alert("Password must be at least 6 characters");
} 
else {
alert("Error: " + error.message);
}

}

});

};

/* =========================
LOGOUT
========================= */
window.logout = function () {

waitForFirebase(function () {

window.signOut(window.auth)
.then(function () {
alert("Logged Out");
window.location.href = "index.html";
})
.catch(function (error) {
alert(error.message);
});

});

};
/* =========================
AUTO LOGOUT AFTER 2 MINUTES INACTIVE
========================= */

let logoutTimer;

function resetLogoutTimer() {

    clearTimeout(logoutTimer);

    logoutTimer = setTimeout(() => {

        if (window.auth && window.signOut) {

            window.signOut(window.auth)
            .then(function () {

                alert("Session expired. Login again.");

                localStorage.clear();
                sessionStorage.clear();

                window.location.href = "/gdsnotes/login.html";

            })
            .catch(function (error) {

                console.log(error);

            });

        }

    }, 2 * 60 * 1000);

}

  // Right Click Disable
  document.addEventListener('contextmenu', event => event.preventDefault());

  // Disable Key Shortcuts (F12, Ctrl+U, Ctrl+Shift+I, Ctrl+S)
  document.onkeydown = function (e) {
    if (e.keyCode == 123) return false; // F12
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'I'.charCodeAt(0)) return false;
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'C'.charCodeAt(0)) return false;
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'J'.charCodeAt(0)) return false;
    if (e.ctrlKey && e.keyCode == 'U'.charCodeAt(0)) return false; // Ctrl+U (View Source)
    if (e.ctrlKey && e.keyCode == 'S'.charCodeAt(0)) return false; // Ctrl+S (Save)
  };

/* USER ACTIVITY DETECT */

window.addEventListener("load", resetLogoutTimer);

document.addEventListener("mousemove", resetLogoutTimer);

document.addEventListener("keypress", resetLogoutTimer);

document.addEventListener("click", resetLogoutTimer);

document.addEventListener("scroll", resetLogoutTimer);

document.addEventListener("touchstart", resetLogoutTimer);
