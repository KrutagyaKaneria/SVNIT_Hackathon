const fs = require('fs');
const ai = require("./src/config/gemini");

async function listModels() {
    try {
        console.log("Fetching model list...");
        const response = await ai.models.list();

        fs.writeFileSync('models_list.json', JSON.stringify(response, null, 2));
        console.log("Model list saved to models_list.json");

    } catch (error) {
        console.error("Error listing models:", error);
    }
}

listModels();
