import { useState, useEffect } from 'react'
import axios from 'axios'
import CrearPedidoForm from './components/CrearPedidoForm'
import './App.css'

interface Pedido {
  id: number
  descripcion: string
  direccionDestino: string
  estado: string
  monto: number
  fechaCreacion: string
}

function App() {
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [conectado, setConectado] = useState(false)

  // Cargar pedidos al iniciar
  useEffect(() => {
    cargarPedidos()
    verificarConexion()
  }, [])

  const cargarPedidos = async () => {
    try {
      setLoading(true)
      // Usar proxy de Vite o URL directa
      const response = await axios.get('/api/pedidos')
      setPedidos(response.data)
      setError(null)
    } catch (err) {
      console.error('Error al cargar pedidos:', err)
      setError('No se pudo conectar al backend. ¿Está corriendo en http://localhost:8080?')
    } finally {
      setLoading(false)
    }
  }

  const verificarConexion = async () => {
    try {
      await axios.get('/api/pedidos/pendientes')
      setConectado(true)
    } catch (err) {
      setConectado(false)
    }
  }

  const handlePedidoCreado = () => {
    cargarPedidos()
  }

  return (
    <div className="app">
      <header className="header">
        <h1>🚚 DeliveryPool</h1>
        <p>Sistema de Gestión de Pedidos</p>
        <div className={`status ${conectado ? 'conectado' : 'desconectado'}`}>
          {conectado ? '🟢 Conectado' : '🔴 Desconectado'}
        </div>
      </header>

      <div className="container">
        <div className="panel">
          <div className="panel-header">
            <h2>📋 Pedidos</h2>
            <button onClick={cargarPedidos} className="btn btn-primary">
              🔄 Actualizar
            </button>
          </div>

          {error && (
            <div className="error-box">
              <strong>⚠️ Error:</strong> {error}
              <br />
              <small>Asegúrate de que el backend esté corriendo en http://localhost:8080</small>
            </div>
          )}

          {loading ? (
            <div className="loading">Cargando pedidos...</div>
          ) : pedidos.length === 0 ? (
            <div className="empty">
              <p>📭 No hay pedidos registrados</p>
              <p>Utiliza el formulario a la derecha para crear un nuevo pedido</p>
            </div>
          ) : (
            <div className="pedidos-list">
              {pedidos.map((pedido) => (
                <div key={pedido.id} className="pedido-card">
                  <div className="pedido-header">
                    <span className="pedido-id">#{pedido.id}</span>
                    <span className={`estado estado-${pedido.estado.toLowerCase()}`}>
                      {pedido.estado}
                    </span>
                  </div>
                  <div className="pedido-body">
                    <h3>{pedido.descripcion}</h3>
                    <p><strong>📍 Destino:</strong> {pedido.direccionDestino}</p>
                    <p><strong>💰 Monto:</strong> ${pedido.monto.toFixed(2)}</p>
                    <p><strong>🕒 Creado:</strong> {new Date(pedido.fechaCreacion).toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="form-panel">
          <CrearPedidoForm onPedidoCreado={handlePedidoCreado} />
        </div>
      </div>
    </div>
  )
}

export default App
