import Account from "./Account.jsx"
import { trial } from "./lib/trial"
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './styles.css'
import './elder.css'
import './elder/voice.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {trial || __LOCAL_DEMO__ ? <App /> : <Account />}
  </React.StrictMode>,
)
import './family/care.css'
import './layout.css'
