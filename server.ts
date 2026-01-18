const { fastify, updateStatus } = buildServer();

const processor = new FileProcessor('./input/CLIENTES_IN_0425.dat', (count) => {
  updateStatus(true, count); // Esto actualiza el estado que ve el endpoint /health
});

// Arrancamos el proceso sin bloquear el inicio del servidor
processor.start()
  .then(() => updateStatus(false, 100000)) // Al finalizar ponemos processing en false
  .catch(console.error);

fastify.listen({ port: 3000, host: '0.0.0.0' });