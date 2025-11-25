
import os
import logging
import json
import google.generativeai as genai
import requests
from flask import Flask, render_template, request, redirect, url_for, flash, session, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from flask_login import LoginManager, login_user, logout_user, login_required, current_user
from twilio.rest import Client

# Configure logging
logging.basicConfig(level=logging.DEBUG)

# Initialize the app
app = Flask(__name__)
app.secret_key = os.environ.get("SESSION_SECRET", "default-secret-key-for-development")

# Configure SQLAlchemy with a default SQLite database if no DATABASE_URL is provided
database_url = os.environ.get('DATABASE_URL', 'sqlite:///rupee_splitter.db')
# Handle potential "postgres://" to "postgresql://" conversion (required for some providers)
if database_url.startswith("postgres://"):
    database_url = database_url.replace("postgres://", "postgresql://", 1)
app.config['SQLALCHEMY_DATABASE_URI'] = database_url
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

# Import models after app initialization to avoid circular imports
from models import db, User, Bill, BillItem, Participant

# Initialize the database
db.init_app(app)

# Initialize Flask-Login
login_manager = LoginManager()
login_manager.init_app(app)
login_manager.login_view = 'login'

@login_manager.user_loader
def load_user(user_id):
    return User.query.get(int(user_id))

# Create all database tables
with app.app_context():
    db.create_all()

# Setup Google Gemini API client
api_key = os.environ.get("OPENAI_API_KEY")
genai.configure(api_key=api_key)

# Configure Gemini model parameters
generation_config = {
    "temperature": 0.7,
    "top_p": 0.95,
    "top_k": 0,
    "max_output_tokens": 500,
}

# List available models to debug
try:
    for m in genai.list_models():
        logging.info(f"Available model: {m.name}")
except Exception as e:
    logging.error(f"Error listing models: {str(e)}")

# Create model instance
gemini_model = genai.GenerativeModel(model_name="models/gemini-1.5-pro", generation_config=generation_config)

# Configure Twilio for SMS
twilio_account_sid = os.environ.get('TWILIO_ACCOUNT_SID')
twilio_auth_token = os.environ.get('TWILIO_AUTH_TOKEN')
twilio_phone_number = os.environ.get('TWILIO_PHONE_NUMBER')

if all([twilio_account_sid, twilio_auth_token, twilio_phone_number]):
    logging.info(f"Twilio configuration found - Using phone number: {twilio_phone_number}")
    try:
        twilio_client = Client(twilio_account_sid, twilio_auth_token)
        logging.info("Twilio client initialized successfully")
    except Exception as e:
        logging.error(f"Error initializing Twilio client: {str(e)}")
        twilio_client = None
else:
    logging.warning("Twilio configuration missing or incomplete - SMS may not work")
    twilio_client = None

# All your routes and handlers go here...
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/about')
def about():
    return render_template('about.html')

@app.route('/login', methods=['GET', 'POST'])
def login():
    error = None
    if request.method == 'POST':
        email = request.form.get('email')
        password = request.form.get('password')
        
        user = User.query.filter_by(email=email).first()
        
        if user and check_password_hash(user.password_hash, password):
            login_user(user)
            flash('Successfully logged in!', 'success')
            next_page = request.args.get('next')
            return redirect(next_page or url_for('index'))
        else:
            error = 'Invalid credentials. Please try again.'
    
    return render_template('login.html', error=error)

@app.route('/signup', methods=['GET', 'POST'])
def signup():
    if request.method == 'POST':
        email = request.form.get('email')
        username = request.form.get('username')
        password = request.form.get('password')
        
        existing_email = User.query.filter_by(email=email).first()
        existing_username = User.query.filter_by(username=username).first()
        
        if existing_email:
            flash('Email already registered. Please log in.', 'error')
            return redirect(url_for('login'))
        
        if existing_username:
            flash('Username already taken. Please choose another.', 'error')
            return render_template('signup.html')
        
        password_hash = generate_password_hash(password)
        new_user = User(username=username, email=email, password_hash=password_hash)
        
        db.session.add(new_user)
        db.session.commit()
        
        login_user(new_user)
        flash('Account created successfully!', 'success')
        return redirect(url_for('index'))
    
    return render_template('signup.html')

@app.route('/logout')
@login_required
def logout():
    logout_user()
    flash('You have been logged out.', 'info')
    return redirect(url_for('index'))

@app.route('/guest')
def guest_login():
    session['user'] = 'Guest'
    session['guest'] = True
    return redirect(url_for('bill_splitter'))

@app.route('/bill_splitter')
def bill_splitter():
    return render_template('bill_splitter.html')

@app.route('/cuisine_chatbot')
def cuisine_chatbot():
    return render_template('cuisine_chatbot.html')

@app.route('/analyze_bill', methods=['POST'])
def analyze_bill():
    try:
        data = request.get_json()
        bill_items = data.get('items', [])
        
        if not bill_items:
            return jsonify({'error': 'No bill items provided'}), 400
        
        api_key = os.environ.get("OPENAI_API_KEY")
        if not api_key:
            return jsonify({
                'error': 'Google Gemini API key is not configured.',
                'analysis': 'Unable to analyze bill items.'
            }), 200
            
        content = "Analyze the following bill items and suggest whether they are worth the price in Indian Rupees (₹):\n\n"
        for item in bill_items:
            content += f"- {item['name']}: ₹{item['price']}\n"
        
        prompt = f"""You are a helpful assistant that analyzes bill items and provides insights on value for money.
        
        {content}"""
        
        response = gemini_model.generate_content(prompt)
        analysis = response.text.strip()
        return jsonify({'analysis': analysis})
    
    except Exception as e:
        logging.error(f"Error analyzing bill: {str(e)}")
        return jsonify({
            'error': 'Unable to analyze bill items at this time.',
            'analysis': 'AI analysis is currently unavailable.'
        }), 200

@app.route('/chat_cuisine', methods=['POST'])
def chat_cuisine():
    try:
        data = request.get_json()
        query = data.get('query', '')
        
        if not query:
            return jsonify({'error': 'No query provided'}), 400
        
        api_key = os.environ.get("OPENAI_API_KEY")
        if not api_key:
            return jsonify({
                'error': 'API key not configured',
                'response': 'Service unavailable'
            }), 200
            
        prompt = f"""You are a knowledgeable food and cuisine expert.
        Provide a brief overview about {query} cuisine or dish."""
        
        response = gemini_model.generate_content(prompt)
        cuisine_info = response.text.strip()
        return jsonify({'response': cuisine_info})
    
    except Exception as e:
        logging.error(f"Error in cuisine chatbot: {str(e)}")
        return jsonify({
            'error': 'Service temporarily unavailable',
            'response': 'Unable to provide information at this time.'
        }), 200

@app.route('/send_bill_sms', methods=['POST'])
def send_bill_sms():
    try:
        data = request.get_json()
        name = data.get('name', '')
        phone = data.get('phone', '')
        amount = data.get('amount', '')
        items = data.get('items', [])
        split_method = data.get('split_method', 'equal')
        percentage = data.get('percentage', None)
        
        if not all([name, phone, amount]):
            return jsonify({'error': 'Missing required fields'}), 400
        
        amount_numeric = float(amount.replace('₹', '')) if isinstance(amount, str) else float(amount)
        
        if not twilio_client:
            return jsonify({
                'error': 'SMS service not configured',
                'details': 'Twilio credentials missing'
            }), 400
            
        message_body = f"Hello {name},\n\nYour RupeeSplitter share is ₹{amount_numeric:.2f}"
        
        if split_method == 'percentage' and percentage is not None:
            message_body += f" (Based on your {percentage}% of the total)"
        
        if items:
            total = sum(item['price'] for item in items)
            message_body += f"\n\nTotal bill: ₹{total:.2f}"
            message_body += "\n\nItems:"
            for item in items:
                price = float(item['price'])
                message_body += f"\n- {item['name']}: ₹{price:.2f}"
        
        message_body += "\n\nThank you for using RupeeSplitter!"
        
        try:
            message = twilio_client.messages.create(
                body=message_body,
                from_=twilio_phone_number,
                to=phone
            )
            logging.info(f"SMS sent to {phone}")
            return jsonify({'success': True})
            
        except Exception as sms_error:
            error_str = str(sms_error)
            logging.error(f"SMS failed: {error_str}")
            error_message = "Failed to send SMS"
            if "authenticate" in error_str.lower():
                error_message = "Authentication failed"
            elif "not a valid phone number" in error_str.lower():
                error_message = "Invalid phone number format"
            return jsonify({'error': error_message}), 400
    
    except Exception as e:
        logging.error(f"Error: {str(e)}")
        return jsonify({'error': 'Failed to process request'}), 500

@app.route('/save_bill', methods=['POST'])
@login_required
def save_bill():
    try:
        data = request.get_json()
        title = data.get('title', 'Untitled Bill')
        items = data.get('items', [])
        participants = data.get('participants', [])
        split_method = data.get('split_method', 'equal')
        total_amount = sum(item['price'] for item in items)
        
        new_bill = Bill(
            user_id=current_user.id,
            title=title,
            total_amount=total_amount,
            split_method=split_method
        )
        
        db.session.add(new_bill)
        db.session.flush()
        
        for item in items:
            bill_item = BillItem(
                bill_id=new_bill.id,
                name=item['name'],
                price=item['price']
            )
            db.session.add(bill_item)
        
        for participant in participants:
            amount = None
            percentage = None
            
            if split_method == 'equal':
                amount = total_amount / len(participants)
            else:
                percentage = participant['percentage']
                amount = (percentage / 100) * total_amount
                
            participant_db = Participant(
                bill_id=new_bill.id,
                name=participant['name'],
                percentage=percentage,
                amount=amount
            )
            db.session.add(participant_db)
        
        db.session.commit()
        return jsonify({
            'success': True,
            'message': 'Bill saved successfully!',
            'bill_id': new_bill.id
        })
        
    except Exception as e:
        db.session.rollback()
        logging.error(f"Error saving bill: {str(e)}")
        return jsonify({'error': f'Failed to save bill: {str(e)}'}), 500

@app.route('/my_bills')
@login_required
def my_bills():
    bills = Bill.query.filter_by(user_id=current_user.id).order_by(Bill.created_at.desc()).all()
    return render_template('my_bills.html', bills=bills)

@app.route('/bill/<int:bill_id>')
@login_required
def view_bill(bill_id):
    bill = Bill.query.filter_by(id=bill_id, user_id=current_user.id).first_or_404()
    return render_template('view_bill.html', bill=bill)

@app.route('/api/bills')
@login_required
def get_bills():
    bills = Bill.query.filter_by(user_id=current_user.id).order_by(Bill.created_at.desc()).all()
    return jsonify({
        'bills': [bill.to_dict() for bill in bills]
    })

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
