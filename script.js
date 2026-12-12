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

/* =========================
ADMIN LOGIN - DEBUG VERSION
========================= */

window.adminLogin = function () {

    console.clear();
    console.log("========== ADMIN LOGIN DEBUG ==========");
    console.log("[ADMIN] Login button clicked");

    const emailField = document.getElementById("adminEmail");
    const passwordField = document.getElementById("adminPassword");

    console.log("[ADMIN] Email field:", !!emailField);
    console.log("[ADMIN] Password field:", !!passwordField);

    if (!emailField || !passwordField) {
        console.error("[ADMIN ERROR] Email or Password field not found");
        alert("Admin login fields not found. Check Console.");
        return;
    }

    const email = emailField.value.trim();
    const password = passwordField.value;

    console.log("[ADMIN] Email entered:", email ? "YES" : "NO");
    console.log("[ADMIN] Password entered:", password ? "YES" : "NO");

    if (!email || !password) {
        console.warn("[ADMIN] Email or password is empty");
        alert("Enter email and password");
        return;
    }

    let attempts = 0;

    (function waitForAdminFirebase() {

        console.log("[ADMIN] Checking Firebase:", {
            auth: !!window.auth,
            signInFunction: typeof window.signInWithEmailAndPassword
        });

        if (window.auth && window.signInWithEmailAndPassword) {

            console.log("[ADMIN] Firebase ready. Sending login request...");

            window.signInWithEmailAndPassword(
                window.auth,
                email,
                password
            )
            .then(function (userCredential) {

                console.log("[ADMIN] Firebase login successful");
                console.log("[ADMIN] User UID:", userCredential.user.uid);

                localStorage.setItem("isAdmin", "true");

                console.log("[ADMIN] Redirecting to admin-panel.html");

                window.location.href = "admin-panel.html";

            })
            .catch(function (error) {

                console.error("[ADMIN FIREBASE LOGIN ERROR]", error);
                console.error("[ADMIN ERROR CODE]", error.code);
                console.error("[ADMIN ERROR MESSAGE]", error.message);

                alert(
                    "Admin Login Failed\n" +
                    "Code: " + (error.code || "UNKNOWN") +
                    "\nError: " + (error.message || error)
                );

            });

            return;
        }

        attempts++;

        console.warn("[ADMIN] Firebase not ready. Attempt:", attempts);

        if (attempts >= 30) {

            console.error("[ADMIN ERROR] Firebase failed to load after 30 attempts");

            alert(
                "Firebase load nahi hua.\n" +
                "Console mein [ADMIN ERROR] check karein."
            );

            return;
        }

        setTimeout(waitForAdminFirebase, 300);

    })();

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
const turnstileToken =
  document.querySelector('[name="cf-turnstile-response"]')?.value || "";

if (!turnstileToken) {
  alert("कृपया पहले Security Verification (Turnstile) पूरा करें।");
  return;
}
waitForFirebase(function () {

window.signInWithEmailAndPassword(window.auth, email, password)
.then(async function (userCredential) {
const verifyRes = await fetch(
    "https://payment-backend-2-g6go.onrender.com/api/verify-turnstile",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: turnstileToken })
    }
  );
  const verifyData = await verifyRes.json();

  if (!verifyRes.ok || !verifyData.success) {
    await window.signOut(window.auth);
    if (window.turnstile) window.turnstile.reset();
    alert("Bot verification fail ho gaya. Dobara try karein.");
    return;
  }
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
NATIVE FINGERPRINT SECOND FACTOR
========================= */

window.startNativeBiometricSecondFactor = function () {

    const user = window.pendingSecondFactorUser;
    const idToken = window.pendingSecondFactorIdToken;

    if (!user || !idToken) {
        alert("Please login with email and password first.");
        return;
    }

    if (!window.AndroidBridge ||
        !window.AndroidBridge.authenticateNativeBiometric) {

        document.getElementById("secondFactorStatus").textContent =
            "Fingerprint केवल Android APK में उपलब्ध है।";

        return;
    }

    document.getElementById("secondFactorStatus").textContent =
        "Fingerprint verification शुरू हो रहा है...";

    window.AndroidBridge.authenticateNativeBiometric(
        user.uid,
        idToken
    );
};
// Phone ke enrolled fingerprint se verification
window.startPhoneLockFingerprint = function () {
    window.startNativeBiometricSecondFactor();
};

// Native fingerprint registration
window.registerNativeBiometric = function () {

    const user = window.pendingSecondFactorUser;
    const idToken = window.pendingSecondFactorIdToken;

    if (!user || !idToken) {
        alert("Please login first.");
        return;
    }

    if (!window.AndroidBridge ||
        !window.AndroidBridge.registerNativeBiometric) {
        alert("Fingerprint registration केवल Android APK में उपलब्ध है।");
        return;
    }

    document.getElementById("secondFactorStatus").textContent =
        "Fingerprint registration शुरू हो रहा है...";

    window.AndroidBridge.registerNativeBiometric(user.uid, idToken);
};

// Registration success event
window.addEventListener("rshNativeBiometricRegistered", function () {

    document.getElementById("biometricRegistrationOptions").hidden = true;

    document.getElementById("secondFactorStatus").textContent =
        "Fingerprint सफलतापूर्वक Register हो गया। अब Fingerprint से Verify करें।";
});
window.addEventListener(
    "rshNativeBiometricAuthenticated",
    function (event) {

        const result = event.detail;

        if (!result || !result.biometricSessionToken) {
            alert("Biometric verification failed.");
            return;
        }

        sessionStorage.setItem(
            "biometricSessionToken",
            result.biometricSessionToken
        );

        window.location.href = "dashboard.html";
    }
);

window.addEventListener(
    "rshNativeBiometricError",
    function (event) {

        const error = String(event.detail || "");

        const registrationOptions =
            document.getElementById("biometricRegistrationOptions");

        document.getElementById("secondFactorStatus").textContent =
            "Fingerprint verification failed: " + error;

        if (registrationOptions) {
            registrationOptions.hidden =
                !error.includes("BIOMETRIC_NOT_REGISTERED");
        }
    }
);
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

    }, 3 * 60 * 1000);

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
/* =========================
EMAIL OTP SECOND FACTOR
========================= */

window.startEmailOtpSecondFactor = async function () {

    const user = window.pendingSecondFactorUser;
    const idToken = window.pendingSecondFactorIdToken;
    const status = document.getElementById("emailOtpStatus");

    if (!user || !idToken) {
        alert("Please login with email and password first.");
        return;
    }

    status.textContent = "Email OTP भेजा जा रहा है...";

    try {
        const sendResponse = await fetch(
            "https://payment-backend-2-g6go.onrender.com/api/candidate-otp/email/send",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": "Bearer " + idToken
                },
                body: JSON.stringify({})
            }
        );

        const sendData = await sendResponse.json();

        if (!sendResponse.ok || !sendData.success) {
            throw new Error(sendData.error || "EMAIL_OTP_SEND_FAILED");
        }

        status.textContent =
            "OTP आपके registered email पर भेज दिया गया है: " +
            sendData.maskedEmail;

        let otpInput = document.getElementById("emailOtpInput");

        if (!otpInput) {
            otpInput = document.createElement("input");
            otpInput.id = "emailOtpInput";
            otpInput.type = "text";
            otpInput.inputMode = "numeric";
            otpInput.autocomplete = "one-time-code";
            otpInput.maxLength = 6;
            otpInput.placeholder = "Enter 6-digit Email OTP";

            const verifyButton = document.createElement("button");
            verifyButton.type = "button";
            verifyButton.textContent = "Verify Email OTP";
            verifyButton.onclick = verifyEmailOtp;

            status.after(otpInput);
            otpInput.after(verifyButton);
        }

        window.emailOtpChallengeId = sendData.challengeId;

    } catch (error) {
        status.textContent = "Error: " + error.message;
    }
};


/* VERIFY EMAIL OTP */

window.verifyEmailOtp = async function () {

    const user = window.pendingSecondFactorUser;
    const idToken = window.pendingSecondFactorIdToken;
    const otpInput = document.getElementById("emailOtpInput");
    const status = document.getElementById("emailOtpStatus");

    const otp = otpInput ? otpInput.value.trim() : "";

    if (!/^[0-9]{6}$/.test(otp)) {
        status.textContent = "कृपया 6 अंकों का सही OTP दर्ज करें।";
        return;
    }

    try {
        status.textContent = "OTP verify हो रहा है...";

        const response = await fetch(
            "https://payment-backend-2-g6go.onrender.com/api/candidate-otp/email/verify",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": "Bearer " + idToken
                },
                body: JSON.stringify({
                    challengeId: window.emailOtpChallengeId,
                    otp: otp
                })
            }
        );

        const data = await response.json();

        if (!response.ok || !data.success || !data.secondFactorToken) {
            throw new Error(data.error || "EMAIL_OTP_VERIFICATION_FAILED");
        }

        sessionStorage.setItem(
            "biometricSessionToken",
            data.secondFactorToken
        );

        status.textContent = "Email OTP सत्यापित हो गया।";

        window.location.href = "dashboard.html";

    } catch (error) {
        status.textContent = "Verification failed: " + error.message;
    }
};
