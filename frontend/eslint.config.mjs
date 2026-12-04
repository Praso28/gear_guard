import nextVitals from 'eslint-config-next/core-web-vitals';

const config = [
    { ignores: ['.next/**', 'out/**', 'node_modules/**'] },
    ...nextVitals,
    {
        // React Compiler rules. The app is not built with the compiler, and the
        // fetch-in-useEffect pattern they flag is safe without it.
        rules: {
            'react-hooks/immutability': 'off',
            'react-hooks/set-state-in-effect': 'off',
        },
    },
];

export default config;
