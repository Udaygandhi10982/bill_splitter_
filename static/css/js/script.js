document.addEventListener('DOMContentLoaded', function() {
    // Bill Splitter functionality
    const billItemsList = document.getElementById('bill-items-list');
    const addItemForm = document.getElementById('add-item-form');
    const itemNameInput = document.getElementById('item-name');
    const itemPriceInput = document.getElementById('item-price');
    const participantsList = document.getElementById('participants-list');
    const addParticipantForm = document.getElementById('add-participant-form');
    const participantNameInput = document.getElementById('participant-name');
    const splitMethodRadios = document.querySelectorAll('input[name="split-method"]');
    const equalSplitDiv = document.getElementById('equal-split-container');
    const percentageSplitDiv = document.getElementById('percentage-split-container');
    const calculateBtn = document.getElementById('calculate-split-btn');
    const analyzeBtn = document.getElementById('analyze-bill-btn');
    const totalBillAmount = document.getElementById('total-bill-amount');
    const analysisResults = document.getElementById('analysis-results');
    const sendEmailBtn = document.getElementById('send-email-btn');
    const emailStatus = document.getElementById('email-status');
    const sendSmsBtn = document.getElementById('send-sms-btn');
    const smsStatus = document.getElementById('sms-status');
    const saveBillBtn = document.getElementById('save-bill-btn');
    const confirmSaveBillBtn = document.getElementById('confirm-save-bill-btn');
    const saveBillStatus = document.getElementById('save-bill-status');
    
    // No longer need to convert USD to INR as we're working directly in INR
    const USD_TO_INR_RATE = 1; // Set to 1 to keep existing code working
    
    // Cuisine Chatbot functionality
    const chatMessages = document.getElementById('chat-messages');
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    
    // Bill items and participants arrays
    let billItems = [];
    let participants = [];
    
    // Add event listeners for Bill Splitter
    if (addItemForm) {
        addItemForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            const name = itemNameInput.value.trim();
            const price = parseFloat(itemPriceInput.value);
            
            if (name && !isNaN(price) && price > 0) {
                const item = { name, price };
                billItems.push(item);
                renderBillItems();
                updateTotalAmount();
                
                // Clear form
                itemNameInput.value = '';
                itemPriceInput.value = '';
            }
        });
    }
    
    if (addParticipantForm) {
        addParticipantForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            const name = participantNameInput.value.trim();
            
            if (name) {
                const participant = { 
                    name, 
                    percentage: participants.length === 0 ? 100 : 0 
                };
                participants.push(participant);
                renderParticipants();
                
                // Clear form
                participantNameInput.value = '';
            }
        });
    }
    
    if (splitMethodRadios) {
        splitMethodRadios.forEach(radio => {
            radio.addEventListener('change', function() {
                if (this.value === 'equal') {
                    equalSplitDiv.classList.remove('d-none');
                    percentageSplitDiv.classList.add('d-none');
                    // Hide all percentage sliders when equal split is selected
                    document.querySelectorAll('.percentage-slider-container').forEach(container => {
                        container.classList.add('d-none');
                    });
                } else {
                    equalSplitDiv.classList.add('d-none');
                    percentageSplitDiv.classList.remove('d-none');
                    // Show all percentage sliders when percentage split is selected
                    document.querySelectorAll('.percentage-slider-container').forEach(container => {
                        container.classList.remove('d-none');
                    });
                }
                
                // Re-render participants to update UI based on the selected split method
                renderParticipants();
            });
        });
    }
    
    if (calculateBtn) {
        calculateBtn.addEventListener('click', calculateSplit);
    }
    
    if (analyzeBtn) {
        analyzeBtn.addEventListener('click', analyzeBill);
    }
    
    // Add event listener for Send Email button in modal
    if (sendEmailBtn) {
        sendEmailBtn.addEventListener('click', function() {
            // Make sure we have the emailStatus element
            const emailStatus = document.getElementById('email-status');
            if (!emailStatus) {
                console.error('email-status element not found');
                return;
            }
            
            const nameInput = document.getElementById('recipient-name');
            const emailInput = document.getElementById('recipient-email');
            const amountInput = document.getElementById('recipient-amount');
            const percentageInput = document.getElementById('recipient-percentage');
            
            // Validate inputs exist
            if (!nameInput || !emailInput || !amountInput) {
                emailStatus.innerHTML = '<div class="alert alert-danger">Form elements not found. Please try again later.</div>';
                return;
            }
            
            const name = nameInput.value.trim();
            const email = emailInput.value.trim();
            const amount = amountInput.value;
            const percentage = percentageInput ? percentageInput.value : null;
            const splitMethod = percentage ? 'percentage' : 'equal';
            
            if (!name || !email) {
                emailStatus.innerHTML = '<div class="alert alert-danger">Please fill in all required fields.</div>';
                return;
            }
            
            // Show loading state
            emailStatus.innerHTML = '<div class="d-flex justify-content-center"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div></div>';
            
            // Prepare data for API
            const data = {
                name: name,
                email: email,
                amount: amount,
                items: billItems,
                split_method: splitMethod
            };
            
            if (percentage) {
                data.percentage = percentage;
            }
            
            // Send API request
            fetch('/send_bill_share', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(data),
            })
            .then(response => {
                // Check if the response is JSON
                const contentType = response.headers.get('content-type');
                if (contentType && contentType.includes('application/json')) {
                    return response.json();
                } else {
                    // If not JSON, handle it as an error
                    throw new Error('The server returned an invalid response. The server might be experiencing issues.');
                }
            })
            .then(result => {
                if (result.error) {
                    // Format the error message nicely with specific advice for Gmail
                    let errorMessage = result.error;
                    let errorHtml = `<div class="alert alert-danger">${errorMessage}</div>`;
                    
                    // If it's a Gmail authentication error, provide more helpful information
                    if (errorMessage.includes('Gmail authentication failed') || 
                        errorMessage.includes('Username and Password not accepted')) {
                        errorHtml += `
                        <div class="alert alert-info mt-2">
                            <strong>Gmail Authentication Tips:</strong>
                            <ul class="mb-0 mt-2">
                                <li>For Gmail accounts, you need to use an App Password instead of your regular password</li>
                                <li>To create an App Password: 
                                    <ol>
                                        <li>Go to your Google Account > Security</li>
                                        <li>Under "Signing in to Google," select 2-Step Verification</li>
                                        <li>At the bottom of the page, select App passwords</li>
                                        <li>Create a new app password for "Mail"</li>
                                    </ol>
                                </li>
                            </ul>
                        </div>`;
                    }
                    
                    emailStatus.innerHTML = errorHtml;
                } else {
                    emailStatus.innerHTML = '<div class="alert alert-success">Bill share has been sent successfully!</div>';
                    // Clear form fields - making sure the element exists before setting value
                    const emailInput = document.getElementById('recipient-email');
                    if (emailInput) {
                        emailInput.value = '';
                    }
                    
                    // Also clear the name field
                    const nameInput = document.getElementById('recipient-name');
                    if (nameInput) {
                        nameInput.value = '';
                    }
                }
            })
            .catch(error => {
                emailStatus.innerHTML = `<div class="alert alert-danger">Failed to send email: ${error}</div>`;
                console.error('Error:', error);
            });
        });
    }
    
    // Add event listener for SMS button in modal
    if (sendSmsBtn) {
        sendSmsBtn.addEventListener('click', function() {
            // Make sure we have the smsStatus element
            const smsStatus = document.getElementById('sms-status');
            if (!smsStatus) {
                console.error('sms-status element not found');
                return;
            }
            
            const nameInput = document.getElementById('sms-recipient-name');
            const phoneInput = document.getElementById('sms-recipient-phone');
            const amountInput = document.getElementById('sms-recipient-amount');
            const percentageInput = document.getElementById('sms-recipient-percentage');
            
            // Validate inputs exist
            if (!nameInput || !phoneInput || !amountInput) {
                smsStatus.innerHTML = '<div class="alert alert-danger">Form elements not found. Please try again later.</div>';
                return;
            }
            
            const name = nameInput.value.trim();
            const phone = phoneInput.value.trim();
            const amount = amountInput.value;
            const percentage = percentageInput ? percentageInput.value : null;
            const splitMethod = percentage ? 'percentage' : 'equal';
            
            if (!name || !phone) {
                smsStatus.innerHTML = '<div class="alert alert-danger">Please fill in all required fields.</div>';
                return;
            }
            
            // Validate phone format (should start with + and contain only digits)
            if (!phone.startsWith('+') || !/^\+\d+$/.test(phone)) {
                smsStatus.innerHTML = '<div class="alert alert-danger">Phone number must be in international format with country code (e.g., +910123456789)</div>';
                return;
            }
            
            // Show loading state
            smsStatus.innerHTML = '<div class="d-flex justify-content-center"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div></div>';
            
            // Prepare data for API
            const data = {
                name: name,
                phone: phone,
                amount: amount,
                items: billItems,
                split_method: splitMethod
            };
            
            if (percentage) {
                data.percentage = percentage;
            }
            
            // Send API request
            fetch('/send_bill_sms', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(data),
            })
            .then(response => {
                // Check if the response is JSON
                const contentType = response.headers.get('content-type');
                if (contentType && contentType.includes('application/json')) {
                    return response.json();
                } else {
                    // If not JSON, handle it as an error
                    throw new Error('The server returned an invalid response. The server might be experiencing issues.');
                }
            })
            .then(result => {
                if (result.error) {
                    smsStatus.innerHTML = `<div class="alert alert-danger">${result.error}</div>`;
                } else {
                    smsStatus.innerHTML = '<div class="alert alert-success">Bill share has been sent via SMS successfully!</div>';
                    // Clear form fields
                    phoneInput.value = '';
                    nameInput.value = '';
                }
            })
            .catch(error => {
                smsStatus.innerHTML = `<div class="alert alert-danger">Failed to send SMS: ${error}</div>`;
                console.error('Error:', error);
            });
        });
    }

    // Add event listener for Save Bill button
    if (saveBillBtn) {
        saveBillBtn.addEventListener('click', function() {
            // Show the save bill modal
            const saveBillModal = new bootstrap.Modal(document.getElementById('saveBillModal'));
            saveBillModal.show();
        });
    }
    
    // Add event listener for Confirm Save Bill button in modal
    if (confirmSaveBillBtn) {
        confirmSaveBillBtn.addEventListener('click', function() {
            const billTitle = document.getElementById('bill-title').value.trim();
            
            if (!billTitle) {
                saveBillStatus.innerHTML = '<div class="alert alert-danger">Please enter a title for your bill.</div>';
                return;
            }
            
            // Show loading state
            saveBillStatus.innerHTML = '<div class="d-flex justify-content-center"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div></div>';
            
            // Get the split method
            const splitMethod = document.querySelector('input[name="split-method"]:checked').value;
            
            // Prepare data for API
            const data = {
                title: billTitle,
                items: billItems,
                participants: participants,
                split_method: splitMethod
            };
            
            // Send API request
            fetch('/save_bill', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(data),
            })
            .then(response => {
                // Check if the response is JSON
                const contentType = response.headers.get('content-type');
                if (contentType && contentType.includes('application/json')) {
                    return response.json();
                } else {
                    // If not JSON, handle it as an error
                    throw new Error('The server returned an invalid response. The server might be experiencing issues.');
                }
            })
            .then(result => {
                if (result.error) {
                    saveBillStatus.innerHTML = `<div class="alert alert-danger">${result.error}</div>`;
                } else {
                    saveBillStatus.innerHTML = '<div class="alert alert-success">Bill saved successfully!</div>';
                    
                    // Redirect to the bill details page after a short delay
                    setTimeout(() => {
                        window.location.href = `/bill/${result.bill_id}`;
                    }, 1500);
                }
            })
            .catch(error => {
                saveBillStatus.innerHTML = `<div class="alert alert-danger">Failed to save bill: ${error}</div>`;
                console.error('Error:', error);
            });
        });
    }
    
    // Add event listeners for Cuisine Chatbot
    if (chatForm) {
        chatForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            const query = chatInput.value.trim();
            
            if (query) {
                // Add user message to chat
                addMessageToChat('user', query);
                
                // Clear input
                chatInput.value = '';
                
                // Show loading indicator
                addMessageToChat('bot', 'Thinking...');
                
                // Make API request
                fetch('/chat_cuisine', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ query: query }),
                })
                .then(response => {
                    // Check if the response is JSON
                    const contentType = response.headers.get('content-type');
                    if (contentType && contentType.includes('application/json')) {
                        return response.json();
                    } else {
                        // If not JSON, handle it as an error
                        throw new Error('The server returned an invalid response. The server might be experiencing issues.');
                    }
                })
                .then(data => {
                    // Remove loading message
                    chatMessages.removeChild(chatMessages.lastChild);
                    
                    if (data.error) {
                        // Show a more user-friendly error message
                        let errorMessage = data.error;
                        
                        // Check if it's an API key issue and display a friendly message
                        if (errorMessage.includes('API key') || errorMessage.includes('401')) {
                            addMessageToChat('bot', 'I apologize, but the cuisine information service is currently unavailable. Please try again later.');
                        } else if (data.response) {
                            // If we have a response even with an error, show it (graceful fallback)
                            addMessageToChat('bot', data.response);
                        } else {
                            addMessageToChat('bot', 'Sorry, I encountered an issue while retrieving cuisine information. Please try again later.');
                        }
                    } else {
                        addMessageToChat('bot', data.response);
                    }
                })
                .catch(error => {
                    // Remove loading message
                    chatMessages.removeChild(chatMessages.lastChild);
                    addMessageToChat('bot', 'Sorry, I cannot access cuisine information at the moment. Please try again later.');
                    console.error('Error:', error);
                });
            }
        });
    }
    
    // Bill Splitter Helper Functions
    function renderBillItems() {
        if (!billItemsList) return;
        
        billItemsList.innerHTML = '';
        
        billItems.forEach((item, index) => {
            // No need to convert, using price directly as rupees
            const price = item.price.toFixed(2);
            const li = document.createElement('li');
            li.className = 'list-group-item bill-item';
            li.innerHTML = `
                <div>
                    <span class="item-name">${item.name}</span>
                </div>
                <div>
                    <span class="item-price">₹${price}</span>
                    <button type="button" class="btn btn-sm btn-danger ms-2 remove-item-btn" data-index="${index}">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            `;
            billItemsList.appendChild(li);
        });
        
        // Add event listeners to remove buttons
        document.querySelectorAll('.remove-item-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const index = parseInt(this.getAttribute('data-index'));
                billItems.splice(index, 1);
                renderBillItems();
                updateTotalAmount();
            });
        });
    }
    
    function renderParticipants() {
        if (!participantsList) return;
        
        participantsList.innerHTML = '';
        
        participants.forEach((participant, index) => {
            const li = document.createElement('li');
            li.className = 'list-group-item participant-item';
            
            const participantHtml = `
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <span class="participant-name">${participant.name}</span>
                    <button type="button" class="btn btn-sm btn-danger remove-participant-btn" data-index="${index}">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            `;
            
            // Only show the slider if percentage split is selected
            const splitMethod = document.querySelector('input[name="split-method"]:checked').value;
            const sliderHtml = splitMethod === 'percentage' ? `
                <div class="mb-2 percentage-slider-container">
                    <input type="range" class="form-range percentage-slider" 
                           min="0" max="100" value="${participant.percentage}" 
                           data-index="${index}" id="percentage-slider-${index}">
                    <div class="d-flex justify-content-between">
                        <small>0%</small>
                        <small class="percentage-value">${participant.percentage}%</small>
                        <small>100%</small>
                    </div>
                </div>
            ` : '';
            
            li.innerHTML = participantHtml + sliderHtml;
            participantsList.appendChild(li);
        });
        
        // Add event listeners to remove buttons
        document.querySelectorAll('.remove-participant-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const index = parseInt(this.getAttribute('data-index'));
                participants.splice(index, 1);
                renderParticipants();
                updateParticipantPercentages();
            });
        });
        
        // Add event listeners to percentage sliders
        document.querySelectorAll('.percentage-slider').forEach(slider => {
            slider.addEventListener('input', function() {
                const index = parseInt(this.getAttribute('data-index'));
                participants[index].percentage = parseInt(this.value);
                
                // Update displayed percentage
                const percentageValue = this.parentElement.querySelector('.percentage-value');
                percentageValue.textContent = `${participants[index].percentage}%`;
                
                updateParticipantPercentages(index);
            });
        });
        
        updateParticipantPercentages();
    }
    
    function updateTotalAmount() {
        if (!totalBillAmount) return;
        
        const total = billItems.reduce((sum, item) => sum + parseFloat(item.price), 0);
        // No conversion needed, using prices directly as rupees
        totalBillAmount.innerHTML = `<span>₹${total.toFixed(2)}</span>`;
        
        // Store the total for calculations
        window.totalBillAmount = total;
    }
    
    function updateParticipantPercentages(changedIndex = -1) {
        if (participants.length === 0) return;
        
        // Calculate total percentage (excluding the changed one)
        let totalPercentage = 0;
        participants.forEach((participant, index) => {
            if (index !== changedIndex) {
                totalPercentage += participant.percentage;
            }
        });
        
        // If only one participant, set to 100%
        if (participants.length === 1) {
            participants[0].percentage = 100;
            document.querySelector('.percentage-slider').value = 100;
            document.querySelector('.percentage-value').textContent = '100%';
            return;
        }
        
        // Adjust other sliders to maintain 100% total
        if (changedIndex >= 0) {
            const remainingPercentage = 100 - participants[changedIndex].percentage;
            
            if (totalPercentage === 0) {
                // If all others are 0, distribute evenly
                const otherCount = participants.length - 1;
                const evenShare = Math.floor(remainingPercentage / otherCount);
                
                participants.forEach((participant, index) => {
                    if (index !== changedIndex) {
                        participant.percentage = evenShare;
                        const slider = document.getElementById(`percentage-slider-${index}`);
                        if (slider) {
                            slider.value = evenShare;
                            slider.parentElement.querySelector('.percentage-value').textContent = `${evenShare}%`;
                        }
                    }
                });
            } else {
                // Proportionally adjust others
                const factor = remainingPercentage / totalPercentage;
                
                participants.forEach((participant, index) => {
                    if (index !== changedIndex) {
                        participant.percentage = Math.round(participant.percentage * factor);
                        const slider = document.getElementById(`percentage-slider-${index}`);
                        if (slider) {
                            slider.value = participant.percentage;
                            slider.parentElement.querySelector('.percentage-value').textContent = `${participant.percentage}%`;
                        }
                    }
                });
            }
        }
        
        // Final check to ensure exactly 100%
        const finalTotal = participants.reduce((sum, p) => sum + p.percentage, 0);
        if (finalTotal !== 100 && participants.length > 0) {
            // Adjust the first participant to make total 100%
            const diff = 100 - finalTotal;
            participants[0].percentage += diff;
            
            const firstSlider = document.getElementById('percentage-slider-0');
            if (firstSlider) {
                firstSlider.value = participants[0].percentage;
                firstSlider.parentElement.querySelector('.percentage-value').textContent = `${participants[0].percentage}%`;
            }
        }
    }
    
    function calculateSplit() {
        if (billItems.length === 0 || participants.length === 0) {
            alert('Please add both bill items and participants.');
            return;
        }
        
        // Recalculate total from scratch to ensure accuracy
        const totalAmount = billItems.reduce((sum, item) => sum + parseFloat(item.price), 0);
        const resultsContainer = document.getElementById('split-results');
        
        if (!resultsContainer) return;
        
        resultsContainer.innerHTML = '';
        
        const splitMethod = document.querySelector('input[name="split-method"]:checked').value;
        
        if (splitMethod === 'equal') {
            const perPersonAmount = totalAmount / participants.length;
            
            participants.forEach((participant, index) => {
                const amount = perPersonAmount.toFixed(2);
                
                const resultDiv = document.createElement('div');
                resultDiv.className = 'alert alert-info d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2';
                resultDiv.innerHTML = `
                    <div>
                        <strong>${participant.name}</strong> owes <strong>₹${amount}</strong>
                    </div>
                    <div class="d-flex gap-2">
                        <button type="button" class="btn btn-sm btn-outline-primary send-email-btn" 
                          data-name="${participant.name}" 
                          data-amount="${amount}" 
                          data-split-method="equal">
                            <i class="fas fa-envelope me-1"></i> Email
                        </button>
                        <button type="button" class="btn btn-sm btn-outline-success send-sms-btn" 
                          data-name="${participant.name}" 
                          data-amount="${amount}" 
                          data-split-method="equal">
                            <i class="fas fa-sms me-1"></i> SMS
                        </button>
                    </div>
                `;
                resultsContainer.appendChild(resultDiv);
                
                // Update participant with calculated amount
                participant.amount = parseFloat(amount);
            });
        } else { // percentage
            participants.forEach((participant, index) => {
                const amount = ((participant.percentage / 100) * totalAmount).toFixed(2);
                
                const resultDiv = document.createElement('div');
                resultDiv.className = 'alert alert-info d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2';
                resultDiv.innerHTML = `
                    <div>
                        <strong>${participant.name}</strong> (${participant.percentage}%) owes <strong>₹${amount}</strong>
                    </div>
                    <div class="d-flex gap-2">
                        <button type="button" class="btn btn-sm btn-outline-primary send-email-btn" 
                          data-name="${participant.name}" 
                          data-amount="${amount}" 
                          data-percentage="${participant.percentage}" 
                          data-split-method="percentage">
                            <i class="fas fa-envelope me-1"></i> Email
                        </button>
                        <button type="button" class="btn btn-sm btn-outline-success send-sms-btn" 
                          data-name="${participant.name}" 
                          data-amount="${amount}" 
                          data-percentage="${participant.percentage}" 
                          data-split-method="percentage">
                            <i class="fas fa-sms me-1"></i> SMS
                        </button>
                    </div>
                `;
                resultsContainer.appendChild(resultDiv);
                
                // Update participant with calculated amount
                participant.amount = parseFloat(amount);
            });
        }
        
        // Add event listeners to email buttons
        document.querySelectorAll('.send-email-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const name = this.getAttribute('data-name');
                const amount = this.getAttribute('data-amount');
                const percentage = this.getAttribute('data-percentage');
                const splitMethod = this.getAttribute('data-split-method');
                
                // Get modal elements
                const nameField = document.getElementById('recipient-name');
                const amountField = document.getElementById('recipient-amount');
                const percentageField = document.getElementById('recipient-percentage');
                const emailStatus = document.getElementById('email-status');
                
                // Check if fields exist
                if (!nameField || !amountField) {
                    console.error('Modal form fields not found');
                    return;
                }
                
                // Pre-fill the modal fields
                nameField.value = name;
                amountField.value = amount;
                
                if (percentage && percentageField) {
                    percentageField.value = percentage;
                }
                
                // Clear any previous status messages
                if (emailStatus) {
                    emailStatus.innerHTML = '';
                }
                
                // Show the modal
                const emailModal = new bootstrap.Modal(document.getElementById('emailModal'));
                emailModal.show();
            });
        });
        
        // Add event listeners to SMS buttons
        document.querySelectorAll('.send-sms-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const name = this.getAttribute('data-name');
                const amount = this.getAttribute('data-amount');
                const percentage = this.getAttribute('data-percentage');
                const splitMethod = this.getAttribute('data-split-method');
                
                // Get modal elements
                const nameField = document.getElementById('sms-recipient-name');
                const phoneField = document.getElementById('sms-recipient-phone');
                const amountField = document.getElementById('sms-recipient-amount');
                const percentageField = document.getElementById('sms-recipient-percentage');
                const smsStatus = document.getElementById('sms-status');
                
                // Check if fields exist
                if (!nameField || !phoneField || !amountField) {
                    console.error('SMS modal form fields not found');
                    return;
                }
                
                // Pre-fill the modal fields
                nameField.value = name;
                amountField.value = amount;
                
                if (percentage && percentageField) {
                    percentageField.value = percentage;
                }
                
                // Clear any previous status messages
                if (smsStatus) {
                    smsStatus.innerHTML = '';
                }
                
                // Show the modal
                const smsModal = new bootstrap.Modal(document.getElementById('smsModal'));
                smsModal.show();
            });
        });
        
        // Enable save button if authenticated
        if (saveBillBtn) {
            saveBillBtn.disabled = false;
        }
    }
    
    function analyzeBill() {
        if (billItems.length === 0) {
            alert('Please add bill items to analyze.');
            return;
        }
        
        // Show loading state
        if (analysisResults) {
            analysisResults.innerHTML = '<div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div>';
        }
        
        // Make API request
        fetch('/analyze_bill', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ items: billItems }),
        })
        .then(response => response.json())
        .then(data => {
            if (data.error) {
                // If we also have an analysis (graceful fallback from backend)
                if (data.analysis) {
                    // Display the analysis with a warning banner
                    analysisResults.innerHTML = `
                        <div class="alert alert-warning mb-3">
                            <small><i class="fas fa-exclamation-triangle me-2"></i>${data.error}</small>
                        </div>
                        <h5 class="mb-3">AI Bill Analysis:</h5>
                        <p>${data.analysis.replace(/\n/g, '<br>')}</p>
                    `;
                } else {
                    // Just show the error
                    analysisResults.innerHTML = `<div class="alert alert-danger">${data.error}</div>`;
                }
            } else {
                analysisResults.innerHTML = `
                    <h5 class="mb-3">AI Bill Analysis:</h5>
                    <p>${data.analysis.replace(/\n/g, '<br>')}</p>
                `;
            }
        })
        .catch(error => {
            analysisResults.innerHTML = `
                <div class="alert alert-danger">
                    <p>Sorry, we couldn't analyze your bill items right now.</p>
                    <p class="mb-0"><small>You can still use the bill splitting functionality without AI analysis.</small></p>
                </div>`;
            console.error('Error:', error);
        });
    }
    
    // Cuisine Chatbot Helper Functions
    function addMessageToChat(sender, content) {
        if (!chatMessages) return;
        
        const messageDiv = document.createElement('div');
        messageDiv.className = sender === 'user' ? 'message user-message' : 'message bot-message';
        messageDiv.textContent = content;
        
        chatMessages.appendChild(messageDiv);
        
        // Scroll to bottom
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }
});
