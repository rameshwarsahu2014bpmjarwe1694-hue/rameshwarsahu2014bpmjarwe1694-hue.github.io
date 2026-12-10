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
