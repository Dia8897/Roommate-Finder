document.addEventListener('DOMContentLoaded', function() {
  const formSteps = document.querySelectorAll('#onboarding-form .form-step');
  let currentStep = 0;
  
  const showStep = (step) => {
    formSteps.forEach((stepDiv, index) => {
      stepDiv.classList.toggle('active', index === step);
    });
  };

  document.querySelectorAll('#onboarding-form .next-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (validateStep(currentStep)) {
        if (currentStep < formSteps.length - 1) {
          currentStep++;
          showStep(currentStep);
        }
      }
    });      
  });
  
  document.querySelectorAll('#onboarding-form .prev-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (currentStep > 0) {
        currentStep--;
        showStep(currentStep);
      }
    });
  });
  
  document.querySelectorAll('#onboarding-form .skip-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (currentStep < formSteps.length - 1) {
        currentStep++;
        showStep(currentStep);
      }
    });
  });
  
  // Initialize the first step as active
  showStep(currentStep);

  let allCities = [];

  async function loadCities() {
    try {
      const res = await fetch('/data/lebanon_cities.json');
      allCities = await res.json();

      // console.log('Cities loaded:', allCities);
      // Now you can use this to populate a dropdown, autocomplete, etc.
    } catch (err) {
      console.error('Failed to load cities:', err);
    }
  }

  // Enhanced validation logic for each step
  const validateStep = (stepIndex) => {
    const inputs = formSteps[stepIndex].querySelectorAll('input, select');
    let valid = true;
  
    inputs.forEach(input => {
      if (input.hasAttribute('required') && !input.value.trim()) {
        input.style.border = '2px solid red';
        valid = false;
      } else {
        input.style.border = '';
      }
    });

    // If the step is the location step, validate location specifically
    if (stepIndex === 1) { // Assuming step 1 is the location step
      valid = validateLocation() && valid;
    }

    return valid;
  };
  
  // Location validation function
  const validateLocation = () => {
    if(allCities.length == 0){
      loadCities();
    }
    const locationInput = document.getElementById("onboarding-location");
    const validCity = allCities.some(city => getCityLabel(city).toLowerCase() === locationInput.value.trim().toLowerCase());
    console.log(locationInput);
    console.log(validCity);

    if (!validCity) {
      const errorMessage = document.createElement('span');
      errorMessage.textContent = "Please select a valid city from the suggestions.";
      errorMessage.style.color = "red";
      errorMessage.id = "location-error";

      const existingErrorMessage = document.getElementById("location-error");
      if (!existingErrorMessage) {
        locationInput.parentElement.appendChild(errorMessage);
      }
      locationInput.style.border = '2px solid red';
      locationInput.focus();
      return false;
    } else {
      const existingErrorMessage = document.getElementById("location-error");
      if (existingErrorMessage) {
        existingErrorMessage.remove();
      }
      locationInput.style.border = '';
      return true;
    }
  };

    // Get the city label in "City, Country" format
  const getCityLabel = (cityObject) => {
    return `${cityObject.city}, ${cityObject.country}`;
  };


  
    const authModal = document.getElementById("auth-modal");
    const loginForm = document.getElementById("login-form");
    const signupForm = document.getElementById("signup-form");
    const loginTab = document.getElementById("login-tab");
    const signupTab = document.getElementById("signup-tab");
    const openLoginBtn = document.getElementById("open-login");
    const openSignupBtn = document.getElementById("open-signup");
    const closeModalBtn = document.getElementById("close-modal");
  
    // Function to open the auth modal with the specified tab ("login" or "signup")
    function openAuthModal(tab) {
      authModal.style.display = "block";
      if (tab === "login") {
        loginForm.classList.add("active");
        signupForm.classList.remove("active");
        loginTab.classList.add("active");
        signupTab.classList.remove("active");
      } else {
        signupForm.classList.add("active");
        loginForm.classList.remove("active");
        signupTab.classList.add("active");
        loginTab.classList.remove("active");
      }
    }
  
    // Function to close the modal
    function closeAuthModal() {
      authModal.style.display = "none";
    }
  
    // Click event for opening login modal
    openLoginBtn.addEventListener("click", function (e) {
      e.preventDefault();
      openAuthModal("login");
    });
  
    // Click event for opening signup modal
    openSignupBtn.addEventListener("click", function (e) {
      e.preventDefault();
      openAuthModal("signup");
    });
  
    // Click event for closing the modal
    closeModalBtn.addEventListener("click", function () {
      closeAuthModal();
    });
  
    // Toggle tabs within the modal
    loginTab.addEventListener("click", function () {
      openAuthModal("login");
    });
  
    signupTab.addEventListener("click", function () {
      openAuthModal("signup");
    });
  
    // Optionally, close the modal when clicking outside the modal-content
    window.addEventListener("click", function (e) {
      if (e.target === authModal) {
        closeAuthModal();
      }
    });
  });