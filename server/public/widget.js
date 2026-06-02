console.log("🚀 RevenuePilot Widget Loaded Successfully");

// MENTOR FIX: Dynamically determine the backend URL based on where this script is hosted!
// We capture this immediately while the script loads.
const scriptSource = document.currentScript ? document.currentScript.src : 'http://localhost:5000';
const API_BASE = new URL(scriptSource).origin;

function RevenuePilot(config) {
    const button = document.getElementById(config.buttonId);
    
    if (!button) {
        console.error(`RevenuePilot: Could not find button with ID '${config.buttonId}'`);
        return;
    }

    button.addEventListener('click', async () => {
        const originalText = button.innerText;
        button.innerText = "Connecting securely...";
        button.disabled = true;

        try {
            const email = prompt("Enter your email to start your subscription:");
            
            if (!email) {
                button.innerText = originalText;
                button.disabled = false;
                return;
            }

            // MENTOR FIX: Prevent embarrassing demo typos with Regex
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                alert('Please enter a valid email address.');
                button.innerText = originalText;
                button.disabled = false;
                return;
            }

            // MENTOR FIX: Use the dynamic API_BASE instead of localhost
            const response = await fetch(`${API_BASE}/api/widget/checkout`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    planId: config.planId,
                    billingCycle: config.billingCycle,
                    customerEmail: email
                })
            });

            const data = await response.json();

            if (data.url) {
                // MENTOR FIX: Safer browser navigation
                window.location.assign(data.url); 
            } else {
                alert(`Checkout Failed: ${data.message}`);
                button.innerText = originalText;
                button.disabled = false;
            }

        } catch (error) {
            console.error("Widget Error:", error);
            alert("Something went wrong securely connecting to checkout.");
            button.innerText = originalText;
            button.disabled = false;
        }
    });
}

window.RevenuePilot = RevenuePilot;