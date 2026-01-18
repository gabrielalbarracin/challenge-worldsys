import Fastify from 'fastify';

export const buildServer = () => {
    const fastify = Fastify({
        logger: true // logger rápido de Node.js
    });

    return { fastify };
};




